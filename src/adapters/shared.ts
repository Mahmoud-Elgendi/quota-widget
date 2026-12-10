import type { FieldMapping, ProviderId, ProviderQuota, QuotaWindow } from '../types/quota';
export interface Adapter {
  id: ProviderId; name: string; mark: string; target: string; endpoint: string;
  note: string; parse: (data: unknown) => QuotaWindow[];
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object. Update the endpoint or field mapping in Advanced.');
  return value as Record<string, unknown>;
}
export function at(value: unknown, path: string): unknown {
  if (!path) return undefined;
  return path.split('.').reduce<unknown>((v, key) => v && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined, value);
}
export function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error('Quota field is missing or invalid. Update the field mapping in Advanced.');
  return value;
}
export function iso(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const date = new Date(typeof value === 'number' ? value * 1000 : String(value));
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid reset date.');
  return date.toISOString();
}
export function quota(id: string, label: string, remaining: unknown, total: unknown, unit: QuotaWindow['unit'], reset?: unknown): QuotaWindow {
  const limit = number(total);
  if (limit === 0) throw new Error('Quota limit is zero or unavailable.');
  return { id, label, remaining: Math.min(number(remaining), limit), total: limit, unit, resetsAt: iso(reset) };
}
export function used(id: string, label: string, consumed: unknown, limit: unknown, unit: QuotaWindow['unit'], reset?: unknown) {
  return quota(id, label, Math.max(0, number(limit) - number(consumed)), limit, unit, reset);
}
export function mapped(data: unknown, mappings: FieldMapping[]): QuotaWindow[] {
  if (!mappings.length || mappings.length > 2) throw new Error('Configure one or two quota windows.');
  return mappings.map((m, i) => (m.usedInstead ? used : quota)(`mapped-${i}`, m.label, at(data, m.remainingPath), at(data, m.totalPath), m.unit, at(data, m.resetPath)));
}
export function normalized(adapter: Adapter, data: unknown, mappings?: FieldMapping[]): ProviderQuota {
  const windows = mappings?.length ? mapped(data, mappings) : adapter.parse(data);
  if (!windows.length || windows.length > 2) throw new Error('No supported quota windows found. Configure fields in Advanced.');
  return { id: adapter.id, name: adapter.name, enabled: true, authMode: adapter.id === 'elevenlabs' ? 'api_key' : 'webview', status: 'connected', windows, lastSyncedAt: new Date().toISOString() };
}
