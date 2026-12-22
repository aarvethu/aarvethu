// Command nila-import loads NILA AI knowledge-base rows into
// engagement.nila_kb (migration 135) from a CSV export or the QA workbook.
//
// CSV columns (header row required):
//
//	question,answer,category,language,aliases,source_row
//
// Only question and answer are required; the rest default to ”, 'en', ”,
// and the 1-based data row number. Rows upsert on lower(question) so a re-run
// is idempotent. No new dependency: standard-library packages only.
//
// XLSX input reads the "QA" sheet of the workbook (ID, Category, Intent, Tamil
// question/answer, English question/answer, Tanglish, Keywords, Suggested tab,
// Reference URL, Route, Audience). Each record becomes one 'en' and one 'ta'
// row in engagement.nila_kb, with Tanglish and Keywords as search aliases;
// blank answers, duplicate IDs and non-student records are rejected.
//
// Run from server/:
//
//	go run ./cmd/nila-import --csv=/path/to/nila.csv --dry-run
//	go run ./cmd/nila-import --csv=/path/to/nila.csv --confirm-host=<host>
//	go run ./cmd/nila-import --xlsx=/path/to/NILA_500.xlsx --dry-run
//	go run ./cmd/nila-import --xlsx=/path/to/NILA_500.xlsx --confirm-host=<host>
package main

import (
	"archive/zip"
	"context"
	"encoding/csv"
	"encoding/xml"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net/url"
	"os"
	"os/signal"
	"path"
	"strconv"
	"strings"
	"syscall"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/config"
)

type kbRow struct {
	Question  string
	Answer    string
	Category  string
	Language  string
	Aliases   string
	SourceRow int
}

func main() {
	if err := run(); err != nil {
		slog.Error("nila-import failed", "error", err)
		os.Exit(1)
	}
}

func run() error {
	var csvPath, xlsxPath, dsn, confirm string
	var dryRun bool
	flag.StringVar(&csvPath, "csv", "", "path to NILA knowledge-base CSV (question,answer,category,language,aliases,source_row)")
	flag.StringVar(&xlsxPath, "xlsx", "", "path to NILA QA workbook (.xlsx, sheet \"QA\")")
	flag.StringVar(&dsn, "dsn", "", "database DSN (default: DB_MAINT_DSN, else DB_DSN from server/.env)")
	flag.StringVar(&confirm, "confirm-host", "", "required for a non-local database: must equal the DSN host")
	flag.BoolVar(&dryRun, "dry-run", false, "parse and validate the input only; write nothing")
	flag.Parse()

	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo})))
	if (csvPath == "") == (xlsxPath == "") {
		return errors.New("pass exactly one of --csv or --xlsx")
	}
	if err := config.LoadEnvFile(".env"); err != nil {
		return fmt.Errorf("load server/.env: %w", err)
	}

	var rows []kbRow
	var skipped int
	var err error
	if xlsxPath != "" {
		rows, skipped, err = readXLSX(xlsxPath)
	} else {
		rows, skipped, err = readCSV(csvPath)
	}
	if err != nil {
		return err
	}
	slog.Info("input parsed", "valid", len(rows), "skipped", skipped)
	if dryRun || len(rows) == 0 {
		return nil
	}

	if dsn == "" {
		dsn = firstNonEmpty(os.Getenv("DB_MAINT_DSN"), os.Getenv("DB_DSN"))
	}
	if dsn == "" {
		return errors.New("no DSN: pass --dsn or set DB_MAINT_DSN / DB_DSN in server/.env")
	}
	host, err := dsnHost(dsn)
	if err != nil {
		return err
	}
	if !isLocalHost(host) {
		if confirm == "" {
			return fmt.Errorf("refusing to write to a non-local database %q without --confirm-host=%s", host, host)
		}
		if !strings.EqualFold(confirm, host) {
			return fmt.Errorf("--confirm-host=%q does not match the DSN host %q", confirm, host)
		}
	}
	slog.Info("database target", "host", host, "rows", len(rows))

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		return fmt.Errorf("connect database: %w", err)
	}
	defer conn.Close(context.Background())

	tx, err := conn.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(context.Background()) //nolint:errcheck // committed below

	if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role', 'admin', true)`); err != nil {
		return fmt.Errorf("set rls role: %w", err)
	}
	inserted, updated := 0, 0
	for _, row := range rows {
		var id int64
		var didInsert bool
		err := tx.QueryRow(ctx, `
			INSERT INTO engagement.nila_kb (question, answer, category, language, aliases, source_row)
			VALUES ($1, $2, $3, $4, $5, $6)
			ON CONFLICT (lower(question)) DO UPDATE
			   SET answer = EXCLUDED.answer,
			       category = EXCLUDED.category,
			       language = EXCLUDED.language,
			       aliases = EXCLUDED.aliases,
			       source_row = EXCLUDED.source_row,
			       updated_at = now()
			RETURNING id, (xmax = 0)`,
			row.Question, row.Answer, row.Category, row.Language, row.Aliases, row.SourceRow).Scan(&id, &didInsert)
		if err != nil {
			return fmt.Errorf("row %d: %w", row.SourceRow, err)
		}
		if didInsert {
			inserted++
		} else {
			updated++
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit: %w", err)
	}
	slog.Info("nila import complete", "inserted", inserted, "updated", updated)
	return nil
}

func readCSV(path string) ([]kbRow, int, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, 0, err
	}
	defer f.Close()
	cr := csv.NewReader(f)
	cr.FieldsPerRecord = -1
	cr.LazyQuotes = true

	header, err := cr.Read()
	if err != nil {
		return nil, 0, fmt.Errorf("read header: %w", err)
	}
	idx := map[string]int{}
	for i, h := range header {
		idx[strings.ToLower(strings.TrimSpace(strings.TrimPrefix(h, "\ufeff")))] = i
	}
	qIdx, okQ := idx["question"]
	aIdx, okA := idx["answer"]
	if !okQ || !okA {
		return nil, 0, fmt.Errorf("csv header must include question and answer columns, got %v", header)
	}
	get := func(rec []string, name string) string {
		if i, ok := idx[name]; ok && i < len(rec) {
			return strings.TrimSpace(rec[i])
		}
		return ""
	}
	var out []kbRow
	skipped := 0
	rowNum := 1
	for {
		rec, err := cr.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, 0, fmt.Errorf("row %d: %w", rowNum+1, err)
		}
		rowNum++
		q := strings.Join(strings.Fields(rec[qIdx]), " ")
		a := ""
		if aIdx < len(rec) {
			a = strings.TrimSpace(rec[aIdx])
		}
		if len([]rune(q)) < 3 || len([]rune(q)) > 500 || len([]rune(a)) < 5 || len([]rune(a)) > 4000 {
			skipped++
			continue
		}
		lang := get(rec, "language")
		if lang == "" {
			lang = "en"
		}
		srcRow := rowNum - 1
		out = append(out, kbRow{
			Question:  q,
			Answer:    a,
			Category:  get(rec, "category"),
			Language:  lang,
			Aliases:   get(rec, "aliases"),
			SourceRow: srcRow,
		})
	}
	return out, skipped, nil
}

type xlsxWorkbook struct {
	Sheets []struct {
		Name string `xml:"name,attr"`
		RID  string `xml:"id,attr"`
	} `xml:"sheets>sheet"`
}

type xlsxRels struct {
	Relationships []struct {
		ID     string `xml:"Id,attr"`
		Target string `xml:"Target,attr"`
	} `xml:"Relationship"`
}

type xlsxCell struct {
	Ref  string `xml:"r,attr"`
	Type string `xml:"t,attr"`
	V    string `xml:"v"`
	IS   struct {
		T string `xml:"t"`
		R []struct {
			T string `xml:"t"`
		} `xml:"r"`
	} `xml:"is"`
}

type xlsxRow struct {
	R     int        `xml:"r,attr"`
	Cells []xlsxCell `xml:"c"`
}

type xlsxSheet struct {
	Rows []xlsxRow `xml:"sheetData>row"`
}

type xlsxSharedStrings struct {
	Items []struct {
		T string `xml:"t"`
		R []struct {
			T string `xml:"t"`
		} `xml:"r"`
	} `xml:"si"`
}

func readXLSX(filePath string) ([]kbRow, int, error) {
	zr, err := zip.OpenReader(filePath)
	if err != nil {
		return nil, 0, fmt.Errorf("open xlsx: %w", err)
	}
	defer zr.Close()
	files := map[string]*zip.File{}
	for _, f := range zr.File {
		files[f.Name] = f
	}
	readXML := func(name string, dst any) error {
		f, ok := files[name]
		if !ok {
			return fmt.Errorf("xlsx missing %s", name)
		}
		rc, err := f.Open()
		if err != nil {
			return err
		}
		defer rc.Close()
		return xml.NewDecoder(rc).Decode(dst)
	}

	var wb xlsxWorkbook
	if err := readXML("xl/workbook.xml", &wb); err != nil {
		return nil, 0, fmt.Errorf("read workbook: %w", err)
	}
	var rels xlsxRels
	if err := readXML("xl/_rels/workbook.xml.rels", &rels); err != nil {
		return nil, 0, fmt.Errorf("read workbook relationships: %w", err)
	}
	relTarget := map[string]string{}
	for _, r := range rels.Relationships {
		relTarget[r.ID] = r.Target
	}
	sheetPath := ""
	for _, s := range wb.Sheets {
		if strings.EqualFold(strings.TrimSpace(s.Name), "QA") {
			target := relTarget[s.RID]
			if target == "" {
				return nil, 0, errors.New("xlsx QA sheet has no relationship target")
			}
			if strings.HasPrefix(target, "/") {
				sheetPath = strings.TrimPrefix(target, "/")
			} else if strings.HasPrefix(target, "xl/") {
				sheetPath = target
			} else {
				sheetPath = path.Join("xl", target)
			}
			break
		}
	}
	if sheetPath == "" {
		return nil, 0, errors.New("xlsx has no sheet named \"QA\"")
	}

	var shared []string
	if _, ok := files["xl/sharedStrings.xml"]; ok {
		var ss xlsxSharedStrings
		if err := readXML("xl/sharedStrings.xml", &ss); err != nil {
			return nil, 0, fmt.Errorf("read shared strings: %w", err)
		}
		for _, it := range ss.Items {
			t := it.T
			if t == "" && len(it.R) > 0 {
				var b strings.Builder
				for _, r := range it.R {
					b.WriteString(r.T)
				}
				t = b.String()
			}
			shared = append(shared, t)
		}
	}

	var sheet xlsxSheet
	if err := readXML(sheetPath, &sheet); err != nil {
		return nil, 0, fmt.Errorf("read QA sheet: %w", err)
	}
	if len(sheet.Rows) == 0 {
		return nil, 0, errors.New("xlsx QA sheet is empty")
	}

	cellText := func(c xlsxCell) string {
		switch c.Type {
		case "inlineStr":
			if c.IS.T != "" {
				return c.IS.T
			}
			var b strings.Builder
			for _, r := range c.IS.R {
				b.WriteString(r.T)
			}
			return b.String()
		case "s":
			i, err := strconv.Atoi(strings.TrimSpace(c.V))
			if err == nil && i >= 0 && i < len(shared) {
				return shared[i]
			}
			return ""
		default:
			return c.V
		}
	}
	colIdx := func(ref string) int {
		n := 0
		for _, r := range ref {
			if r >= 'A' && r <= 'Z' {
				n = n*26 + int(r-'A'+1)
			} else if r >= 'a' && r <= 'z' {
				n = n*26 + int(r-'a'+1)
			} else {
				break
			}
		}
		return n - 1
	}

	header := map[string]string{}
	for _, c := range sheet.Rows[0].Cells {
		h := cellText(c)
		if strings.TrimSpace(h) == "" {
			continue
		}
		// Keep the raw header for Tamil labels and a normalized copy for ASCII.
		header[strings.ToLower(strings.Join(strings.Fields(strings.TrimPrefix(h, "\ufeff")), " "))] = strconv.Itoa(colIdx(c.Ref))
	}
	findCol := func(match func(string) bool) (int, bool) {
		for h, idx := range header {
			if match(h) {
				i, _ := strconv.Atoi(idx)
				return i, true
			}
		}
		return -1, false
	}
	idCol, okID := findCol(func(h string) bool { return h == "id" })
	catCol, okCat := findCol(func(h string) bool { return h == "category" })
	qTACol, okQTA := findCol(func(h string) bool { return strings.Contains(h, "கேள்வி") })
	aTACol, okATA := findCol(func(h string) bool { return strings.Contains(h, "பதில்") })
	qENCol, okQEN := findCol(func(h string) bool { return strings.Contains(h, "question") })
	aENCol, okAEN := findCol(func(h string) bool { return strings.Contains(h, "answer") })
	tanglishCol, _ := findCol(func(h string) bool { return h == "tanglish" })
	keywordsCol, _ := findCol(func(h string) bool { return h == "keywords" })
	audienceCol, okAud := findCol(func(h string) bool { return h == "audience" })
	if !okID || !okCat || !okQTA || !okATA || !okQEN || !okAEN || !okAud {
		return nil, 0, errors.New("xlsx QA sheet header is missing required columns (ID, Category, Tamil question/answer, English question/answer, Audience)")
	}

	headerOffset := 1
	if sheet.Rows[0].R > 0 {
		headerOffset = sheet.Rows[0].R
	}
	cellAt := func(cells []xlsxCell, idx int) string {
		for _, c := range cells {
			if colIdx(c.Ref) == idx {
				return strings.TrimSpace(cellText(c))
			}
		}
		return ""
	}
	get := func(cells []xlsxCell, idx int) string {
		if idx < 0 {
			return ""
		}
		return cellAt(cells, idx)
	}
	var out []kbRow
	seenIDs := map[string]int{}
	var duplicateIDs, nonStudent, blankFields []string
	for _, r := range sheet.Rows[1:] {
		id := get(r.Cells, idCol)
		if id == "" {
			continue
		}
		if prev, dup := seenIDs[id]; dup {
			duplicateIDs = append(duplicateIDs, fmt.Sprintf("%s (rows %d and %d)", id, prev, r.R))
			continue
		}
		seenIDs[id] = r.R
		if aud := strings.ToLower(get(r.Cells, audienceCol)); aud != "student" {
			nonStudent = append(nonStudent, fmt.Sprintf("%s (%q)", id, aud))
			continue
		}
		qEN, aEN := get(r.Cells, qENCol), get(r.Cells, aENCol)
		qTA, aTA := get(r.Cells, qTACol), get(r.Cells, aTACol)
		if qEN == "" || aEN == "" || qTA == "" || aTA == "" {
			blankFields = append(blankFields, id)
			continue
		}
		if len([]rune(qEN)) < 3 || len([]rune(qEN)) > 500 || len([]rune(aEN)) < 5 || len([]rune(aEN)) > 4000 ||
			len([]rune(qTA)) < 3 || len([]rune(qTA)) > 500 || len([]rune(aTA)) < 5 || len([]rune(aTA)) > 4000 {
			return nil, 0, fmt.Errorf("row %d (%s): question or answer length out of bounds", r.R, id)
		}
		cat := get(r.Cells, catCol)
		aliases := strings.Join(nonEmpty(get(r.Cells, tanglishCol), get(r.Cells, keywordsCol)), " ")
		srcRow := r.R - headerOffset
		if srcRow <= 0 {
			srcRow = len(out)/2 + 1
		}
		out = append(out,
			kbRow{Question: qEN, Answer: aEN, Category: cat, Language: "en", Aliases: aliases, SourceRow: srcRow},
			kbRow{Question: qTA, Answer: aTA, Category: cat, Language: "ta", Aliases: aliases, SourceRow: srcRow},
		)
	}
	if len(duplicateIDs) > 0 {
		return nil, 0, fmt.Errorf("duplicate IDs in QA sheet: %s", strings.Join(duplicateIDs, ", "))
	}
	if len(nonStudent) > 0 {
		return nil, 0, fmt.Errorf("non-student records in QA sheet: %s", strings.Join(nonStudent, ", "))
	}
	if len(blankFields) > 0 {
		return nil, 0, fmt.Errorf("blank question or answer in QA sheet for IDs: %s", strings.Join(blankFields, ", "))
	}
	return out, 0, nil
}

func nonEmpty(vals ...string) []string {
	var out []string
	for _, v := range vals {
		if v = strings.TrimSpace(v); v != "" {
			out = append(out, v)
		}
	}
	return out
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}

func dsnHost(dsn string) (string, error) {
	u, err := url.Parse(dsn)
	if err != nil || u.Hostname() == "" {
		return "", errors.New("could not parse a host from the DSN")
	}
	return u.Hostname(), nil
}

func isLocalHost(host string) bool {
	h := strings.ToLower(host)
	return h == "localhost" || h == "127.0.0.1" || h == "::1" || h == "host.docker.internal"
}
