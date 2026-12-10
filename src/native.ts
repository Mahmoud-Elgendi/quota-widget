import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { defaults } from './adapters';
import type { Snapshot } from './types/quota';
export const native = isTauri();
const previewKey = 'quota-browser-preview-v1';
export async function command<T = void>(name: string, args?: Record<string, unknown>): Promise<T> {
  if (native) return invoke<T>(name, args);
  // Browser mode is an explicitly separate local preview, never an authentication transport.
  if (name === 'load_state') return JSON.parse(localStorage.getItem(previewKey) ?? JSON.stringify({ preferences: defaults(), quotas: {} })) as T;
  if (name === 'save_preferences' || name === 'save_quota') {
    const state = await command<Snapshot>('load_state');
    if (name === 'save_preferences') state.preferences = args!.preferences as Snapshot['preferences'];
    else { const q = args!.quota as Snapshot['quotas'][keyof Snapshot['quotas']]; if (q) state.quotas[q.id] = q; }
    localStorage.setItem(previewKey, JSON.stringify(state));
    window.dispatchEvent(new Event('quota-state'));
    return undefined as T;
  }
  throw new Error('Available in the desktop app. Run npm run desktop.');
}
export async function subscribe(event: string, handler: () => void) {
  if (native) return listen(event, handler);
  const name = event === 'state-changed' ? 'quota-state' : event;
  window.addEventListener(name, handler);
  const storage = (e: StorageEvent) => { if (e.key === previewKey) handler(); };
  if (event === 'state-changed') window.addEventListener('storage', storage);
  return () => { window.removeEventListener(name, handler); window.removeEventListener('storage', storage); };
}
export async function openSettings(provider?: string) {
  if (native) return command('open_settings', { provider: provider ?? null });
  window.open(`${location.origin}/?settings${provider ? `&provider=${provider}` : ''}`, 'quota-settings', 'width=880,height=760');
}
