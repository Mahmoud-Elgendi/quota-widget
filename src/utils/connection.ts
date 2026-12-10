import type { ProviderConfig, QuotaWindow } from '../types/quota';

export function manualWindow(label: string, remaining: string, total: string, unit: QuotaWindow['unit']): QuotaWindow {
  if (!label.trim() || remaining.trim() === '' || total.trim() === '') throw new Error('Enter a label, remaining amount, and total quota.');
  const left = Number(remaining); const limit = Number(total);
  if (!Number.isFinite(left) || !Number.isFinite(limit) || limit <= 0 || left < 0 || left > limit) throw new Error('Remaining must be between zero and a positive total.');
  if (unit === 'percent' && limit !== 100) throw new Error('Use a total of 100 for percentage windows.');
  return { id: 'manual-primary', label: label.trim(), remaining: left, total: limit, unit, fallbackSubtext: 'Updated manually' };
}
export function connectionConfig(original: ProviderConfig, endpoint: string, manual?: QuotaWindow): ProviderConfig {
  return { ...original, enabled: true, endpoint: endpoint.trim(), manualWindows: manual ? [manual] : undefined };
}
