---
description: Decompose a task into atomic vertical slices for .planning/STATE.md (read-only)
agent: plan
---
Current active state:
!`cat .planning/STATE.md 2>/dev/null || echo "No .planning/STATE.md yet"`

Git context:
!`git branch --show-current && git status -s | head -20`

Task to decompose: $ARGUMENTS

Instructions:
1. Inspect the codebase read-only for exact `file:line` seams and cross-layer impact (DB -> API -> shared types -> UI -> tests).
2. Break the task into small vertical slices (`T1`, `T2`, ...) — each sized for ONE fresh session (ideally <=4 files touched).
3. Give EVERY row one deterministic Verify Command that exits `0` only when truly complete (wrap runtime/DB/E2E checks with `scripts/verify-local.sh`). Never write vague checks like "verify manually".
4. Output ONLY the proposed Markdown table rows, dependency order (if any), and open human decisions (if any).
5. Do NOT edit source code or write `.planning/STATE.md` until I explicitly approve the rows.
