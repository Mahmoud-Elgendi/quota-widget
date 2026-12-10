import type { Preferences, ProviderQuota } from '../types/quota';
import { expiring } from './timeFormat';
export interface Alert { key: string; title: string; body: string }
export function notificationRules(previous: ProviderQuota | undefined, next: ProviderQuota, rules: Preferences['alerts'], now = Date.now()): Alert[] {
  const alerts: Alert[] = [];
  const add = (key: string, body: string) => alerts.push({ key: `${next.id}:${key}`, title: next.name, body });
  // Each successful connection starts a new expiry episode, independent of polling frequency.
  if (rules.session && next.status === 'expired' && previous?.status !== 'expired') add(`session:${previous?.lastSyncedAt ?? 'initial'}`, 'Session expired. Reconnect in Quota settings.');
  if (next.status !== 'connected') return alerts;
  for (const w of next.windows) {
    const old = previous?.windows.find(o => o.id === w.id);
    const cycle = w.resetsAt ?? 'undated';
    if (rules.reset && old?.remaining === 0 && w.remaining > 0) add(`reset:${w.id}:${cycle}`, `${w.label} is available again.`);
    if (rules.low && w.total > 0 && w.remaining / w.total * 100 <= rules.threshold && (!old || old.remaining / old.total * 100 > rules.threshold || old.resetsAt !== w.resetsAt)) add(`low:${w.id}:${cycle}`, `${w.label}: ${Math.round(w.remaining / w.total * 100)}% remaining.`);
  }
  if (rules.expiry && next.resetBank && next.resetBank.count > 0 && expiring(next.resetBank.expiresAt, now)) add(`bank:${next.resetBank.expiresAt}`, `${next.resetBank.count} reset(s) expire within 48 hours.`);
  if (rules.expiry && next.renewsAt && expiring(next.renewsAt, now)) add(`renewal:${next.renewsAt}`, 'Your subscription renewal is within 48 hours.');
  return alerts;
}
