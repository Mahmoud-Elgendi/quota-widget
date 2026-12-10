export function ProgressBar({ remaining, total, label }: { remaining: number; total: number; label: string }) {
  const percent = Math.max(0, Math.min(100, total > 0 ? remaining / total * 100 : 0));
  return <div className={`progress ${percent === 0 ? 'empty' : ''}`} role="progressbar" aria-label={label} aria-valuenow={remaining} aria-valuemin={0} aria-valuemax={total}><div style={{ transform: `scaleX(${percent / 100})` }}/></div>;
}
