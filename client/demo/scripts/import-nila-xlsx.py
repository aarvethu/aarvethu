#!/usr/bin/env python3
"""Convert the root NILA_500.xlsx 'QA' sheet into src/data/nila-qa.json.

Zero third-party dependencies: reads the .xlsx zip with the Python standard
library so no spreadsheet parser ever enters the browser bundle.

Usage (from client/demo or repo root):
    python3 scripts/import-nila-xlsx.py [path/to/NILA_500.xlsx]
"""
from __future__ import annotations

import json
import re
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
RID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"

# Real column headers in the workbook (NILA_500.xlsx, sheet "QA").
COLS = {
    "id": "ID",
    "category": "Category",
    "intent": "Intent",
    "questionTamil": "கேள்வி • Tamil",
    "answerTamil": "பதில் • Tamil",
    "question": "Question • English",
    "answer": "Answer • English",
    "tanglish": "Tanglish",
    "keywords": "Keywords",
    "suggestedTab": "Suggested tab",
    "referenceUrl": "Reference URL",
    "route": "Route",
    "audience": "Audience",
}


def nfc(value: str) -> str:
    return unicodedata.normalize("NFC", value)


def clean(value: str) -> str:
    """NFC + trim, collapse runs of spaces/tabs, keep meaningful line breaks."""
    value = nfc(value).replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[ \t\u00a0]+", " ", line).strip() for line in value.split("\n")]
    return "\n".join(line for line in lines if line).strip()


def read_sheet_rows(path: Path, sheet_name: str) -> list[list[str]]:
    with zipfile.ZipFile(path) as z:
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        rmap = {r.attrib["Id"]: r.attrib["Target"] for r in rels}
        shared: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            ss = ET.fromstring(z.read("xl/sharedStrings.xml"))
            shared = [
                "".join(t.text or "" for t in si.iter(NS + "t"))
                for si in ss.findall(NS + "si")
            ]

        def cell_value(c: ET.Element) -> str:
            t = c.attrib.get("t")
            v = c.find(NS + "v")
            is_ = c.find(NS + "is")
            if t == "s" and v is not None:
                return shared[int(v.text)]
            if t == "inlineStr" and is_ is not None:
                return "".join(x.text or "" for x in is_.iter(NS + "t"))
            return v.text if v is not None and v.text is not None else ""

        sheet_elem = None
        for s in wb.iter(NS + "sheet"):
            if s.attrib.get("name") == sheet_name:
                sheet_elem = s
                break
        if sheet_elem is None:
            raise SystemExit(f"Sheet {sheet_name!r} not found in {path}")

        target = rmap[sheet_elem.attrib[RID]].lstrip("/")
        sheet_path = target if target.startswith("xl/") else "xl/" + target
        root = ET.fromstring(z.read(sheet_path))
        rows = []
        for r in root.iter(NS + "row"):
            cells = r.findall(NS + "c")
            row: list[str] = []
            for c in cells:
                ref = c.attrib.get("r", "")
                m = re.match(r"([A-Z]+)", ref)
                if m:
                    col_idx = 0
                    for ch in m.group(1):
                        col_idx = col_idx * 26 + (ord(ch) - 64)
                    col_idx -= 1
                    while len(row) < col_idx:
                        row.append("")
                row.append(cell_value(c))
            rows.append(row)
        return rows


def main() -> None:
    here = Path(__file__).resolve().parent
    default_xlsx = here.parents[2] / "NILA_500.xlsx"
    xlsx = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else default_xlsx
    if not xlsx.exists():
        raise SystemExit(f"Workbook not found: {xlsx}")

    rows = read_sheet_rows(xlsx, "QA")
    if not rows:
        raise SystemExit("QA sheet is empty")
    header = [clean(h) for h in rows[0]]
    print("Workbook:", xlsx.name, "sheet: QA | data rows:", len(rows) - 1)
    print("Headers:", header)

    idx = {}
    for field, title in COLS.items():
        if title in header:
            idx[field] = header.index(title)
    missing = [COLS[f] for f in COLS if f not in idx]
    if missing:
        print("Missing columns (left empty):", missing)

    def get(row: list[str], field: str) -> str:
        i = idx.get(field)
        return clean(row[i]) if i is not None and i < len(row) else ""

    entries = []
    seen_ids: set[str] = set()
    skipped_blank = 0
    dup_ids: list[str] = []
    for raw in rows[1:]:
        if not any(str(cell).strip() for cell in raw):
            skipped_blank += 1
            continue
        eid = get(raw, "id")
        question = get(raw, "question")
        question_ta = get(raw, "questionTamil")
        answer = get(raw, "answer")
        answer_ta = get(raw, "answerTamil")
        if not eid or (not question and not question_ta) or (not answer and not answer_ta):
            skipped_blank += 1
            continue
        if eid in seen_ids:
            dup_ids.append(eid)
            continue
        seen_ids.add(eid)
        kw_raw = get(raw, "keywords")
        keywords = []
        for part in re.split(r"[,;]", kw_raw):
            k = clean(part)
            if k and k not in keywords:
                keywords.append(k)
        entries.append(
            {
                "id": eid,
                "category": get(raw, "category"),
                "intent": get(raw, "intent"),
                "questionTamil": question_ta,
                "answerTamil": answer_ta,
                "question": question,
                "answer": answer,
                "tanglish": get(raw, "tanglish"),
                "keywords": keywords,
                "suggestedTab": get(raw, "suggestedTab"),
                "referenceUrl": get(raw, "referenceUrl"),
                "route": get(raw, "route"),
                "audience": get(raw, "audience") or "student",
            }
        )

    out = here.parent / "src" / "data" / "nila-qa.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"Wrote {len(entries)} entries to {out.relative_to(here.parent)} "
        f"(blank/skipped={skipped_blank}, duplicate IDs={len(dup_ids)})"
    )


if __name__ == "__main__":
    main()
