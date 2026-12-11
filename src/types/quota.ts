export const providerIds = ['claude', 'chatgpt', 'cursor', 'magnific', 'midjourney', 'elevenlabs', 'google_flow'] as const;
export type ProviderId = typeof providerIds[number];
export interface QuotaWindow {
  id: string;
  label: string;
  remaining: number;
  total: number; // Zero means the provider reports only a balance, with no limit.
  unit: 'percent' | 'credits' | 'count';
  resetsAt?: string;
  fallbackSubtext?: string;
}
export interface ProviderQuota {
  id: ProviderId;
  name: string;
  enabled: boolean;
  authMode: 'api_key' | 'webview' | 'manual';
  status: 'connected' | 'expired' | 'error' | 'unconfigured';
  windows: QuotaWindow[];
  resetBank?: { count: number; expiresAt: string; highlight?: boolean };
  renewsAt?: string;
  lastSyncedAt?: string;
}
export interface FieldMapping {
  label: string; remainingPath: string; totalPath: string; resetPath: string;
  unit: QuotaWindow['unit']; usedInstead: boolean;
}
export interface ProviderConfig {
  sessionSource?: 'app' | 'browser';
  enabled: boolean; endpoint: string; renewsAt?: string;
  resetBank?: ProviderQuota['resetBank']; manualWindows?: QuotaWindow[];
  mappings?: FieldMapping[];
}
export interface Preferences {
  providers: Record<ProviderId, ProviderConfig>;
  syncMinutes: number;
  locked: boolean;
  alerts: { reset: boolean; low: boolean; expiry: boolean; session: boolean; threshold: number };
}
export interface Snapshot { preferences: Preferences; quotas: Partial<Record<ProviderId, ProviderQuota>> }
