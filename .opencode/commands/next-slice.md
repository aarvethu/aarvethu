---
description: Execute ONLY the first unchecked [ ] row in .planning/STATE.md with hard exit-code verification
---
Current active state:
!`cat .planning/STATE.md 2>/dev/null || echo "ERROR: Missing .planning/STATE.md"`

Git context:
!`git branch --show-current && git status -s | head -20`

Optional explicit row override: $ARGUMENTS

Rules:
1. Select ONLY the FIRST row with status `[ ]` (unless `$ARGUMENTS` explicitly names a single row ID). Ignore all other rows.
2. First print a 1–4 bullet impact trace (exact callers/types/DB tables/tests affected).
3. Edit ONLY the files required for that single slice. Do NOT touch unrelated dirty files, other queue rows, or weaken/skip test assertions.
4. Run the row's exact Verify Command. On failure, diagnose, fix, and re-run (max 3 attempts total).
5. If exit `0`: mark that row `[x]` and update `Last verified commit` in `.planning/STATE.md` (replace the line — keep Handoff <=4 bullets). Do NOT push.
6. If still non-zero after 3 attempts: leave the row `[ ]` and stop immediately.
7. Output ONLY:
   - `ROW <ID>: PASS|FAIL (exit <code>)`
   - Changed files (bullet list, paths only)
   - If FAIL: exact failing command, concise error snippet, and suspected root cause.
   - No long status reports or unrequested audits of other rows.
