// content-audit.ts — dev-only editable-coverage attribute helper.
// Returns a `data-editable` attribute map ONLY when the content-audit overlay
// is enabled (NEXT_PUBLIC_CONTENT_AUDIT=true at build/dev time). In a default
// or production build it returns an empty object, so nothing reaches the DOM.
export type ContentAuditState = "table.field" | "seeded-no-ui" | "local-seed" | string;

export function isContentAuditEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_CONTENT_AUDIT === "true"
  );
}

/**
 * Spread onto a DOM element that represents a content cluster:
 *   <div {...auditAttr("student.dates.list", "local-seed")} />
 * `state` maps to the overlay legend:
 *   - "table.field"  → green  (live API / DB-editable content)
 *   - "seeded-no-ui" → orange (DB seeded, no Admin editor yet)
 *   - "local-seed"   → red dashed (browser local seed only)
 * Anything else is treated as a hardcoded-to-be-migrated key (amber).
 */
export function auditAttr(
  key: string,
  state: Exclude<ContentAuditState, string> | string = "table.field",
): Record<string, string> {
  if (!isContentAuditEnabled()) return {};
  return {
    "data-editable": state === "table.field" ? key : state,
    "data-audit-key": key,
    "data-audit-state": state,
  };
}
