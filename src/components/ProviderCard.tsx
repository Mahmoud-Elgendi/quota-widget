import type { ProviderQuota } from '../types/quota';
import { BrandIcon } from './BrandIcons';
import { ProgressBar } from './ProgressBar';
import { countdown, dateLabel, expiring } from '../utils/timeFormat';
export function ProviderCard({ quota: q, now, reconnect }: { quota: ProviderQuota; now: number; reconnect: () => void }) {
  return <article className={`provider-card ${q.status === 'unconfigured' ? 'unconfigured' : ''} ${q.windows.length === 1 && q.windows[0].unit === 'credits' ? 'credit-card' : ''}`}>
    <header><div className="provider-name"><BrandIcon id={q.id}/><h2>{q.name}</h2></div><button className={`status-dot ${q.status}`} onClick={reconnect} aria-label={`${q.name}: ${q.status}. Open connection settings.`} title={`${q.status}${q.lastSyncedAt ? ` · Last synced ${new Date(q.lastSyncedAt).toLocaleString()}` : ''}`}/></header>
    {q.windows.length ? <div className="quota-windows">{q.windows.map(w => <section className="quota-block" key={w.id}>
      <div className="quota-label"><span>{w.label}</span><strong>{w.remaining.toLocaleString('en-US', { maximumFractionDigits: 1 })}{w.unit === 'percent' ? '%' : ''} <span>left</span></strong></div>
      {w.total > 0 && <ProgressBar remaining={w.remaining} total={w.total} label={`${q.name} ${w.label} remaining`}/>}
      <p className={w.remaining === 0 ? 'exhausted' : ''}>{!w.resetsAt && q.renewsAt ? `Renews ${dateLabel(q.renewsAt, true)}` : countdown(w.resetsAt, now, w.fallbackSubtext ?? (w.remaining === 0 ? 'Limit reached' : 'No reset scheduled'))}</p>
    </section>)}</div> : <div className="connect-empty"><span>No subscription connected yet.</span><button onClick={reconnect}>Set up {q.name} <span aria-hidden="true">↗</span></button></div>}
    {(q.resetBank || q.renewsAt || q.status === 'expired' || q.status === 'error') && <footer>
      {(q.status === 'expired' || q.status === 'error') && <button className="reconnect" onClick={reconnect}>{q.status === 'expired' ? 'Session expired · Reconnect' : 'Sync failed · Review settings'}</button>}
      {q.resetBank && <p className={q.resetBank.highlight || expiring(q.resetBank.expiresAt, now) ? 'bank urgent' : 'bank'}><i/>{q.resetBank.count} {q.resetBank.count === 1 ? 'reset' : 'resets'} <span>· exp. {dateLabel(q.resetBank.expiresAt)}</span></p>}
      {q.renewsAt && q.windows.some(w => w.resetsAt) && <p>Renews {dateLabel(q.renewsAt, true)}</p>}
    </footer>}
    {q.authMode === 'manual' && <span className="manual-label">MANUAL</span>}
  </article>;
}
