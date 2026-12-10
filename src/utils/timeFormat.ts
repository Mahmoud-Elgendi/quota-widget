export function countdown(value?: string, now = Date.now(), fallback = 'No reset scheduled'): string {
  if (!value) return fallback;
  const delta = new Date(value).getTime() - now;
  if (!Number.isFinite(delta)) return fallback;
  if (delta <= 0) return 'Reset due · sync to check';
  const minutes = Math.ceil(delta / 60_000);
  if (minutes < 60) return `Resets in ${minutes} min`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 24) return `Resets in ${hours} ${hours === 1 ? 'hr' : 'hrs'}`;
  const days = Math.ceil(hours / 24);
  return `Resets in ${days} ${days === 1 ? 'day' : 'days'}`;
}
export function dateLabel(value: string, year = false) {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) }) : 'Unknown date';
}
export function expiring(value: string, now = Date.now()) { const d = Date.parse(value) - now; return Number.isFinite(d) && d >= 0 && d <= 48 * 3600_000; }
