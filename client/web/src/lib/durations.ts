// durations.ts — compact duration formatting for queue ages (never "4104h open").
export function formatAgeHours(hours: number): string {
  const h = Math.max(0, Math.round(hours));
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  const rem = h % 24;
  return rem === 0 ? `${d}d` : `${d}d ${rem}h`;
}

export const STALE_AGE_HOURS = 30 * 24;
