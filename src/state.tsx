import { useCallback, useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { adapters, defaults, withCurrentDefaults } from './adapters';
import { normalized } from './adapters/shared';
import { command, native, subscribe } from './native';
import { notificationRules, type Alert } from './utils/notificationRules';
import type { Preferences, ProviderId, ProviderQuota, Snapshot } from './types/quota';

export function effective(snapshot: Snapshot, id: ProviderId): ProviderQuota {
  const config = snapshot.preferences.providers[id];
  const adapter = adapters.find(a => a.id === id)!;
  const cached = snapshot.quotas[id];
  const manual = !!config.manualWindows?.length;
  return {
    id, name: adapter.name, authMode: id === 'elevenlabs' ? 'api_key' : 'webview', status: 'unconfigured', windows: [], ...cached,
    ...(manual ? { windows: config.manualWindows!, authMode: 'manual' as const, status: 'connected' as const } : {}),
    enabled: config.enabled, resetBank: config.resetBank, renewsAt: config.renewsAt,
  };
}
export function useQuota(engine = false) {
  const [snapshot, setSnapshot] = useState<Snapshot>({ preferences: defaults(), quotas: {} });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const latest = useRef(snapshot);
  const running = useRef(false);
  const observed = useRef<Partial<Record<ProviderId, ProviderQuota>>>({});
  const pendingAlerts = useRef(new Map<string, Alert>());
  const load = useCallback(async () => {
    try {
      const s = await command<Snapshot>('load_state');
      s.preferences = withCurrentDefaults(s.preferences);
      latest.current = s; setSnapshot(s); setReady(true);
    } catch (e) { setError(String(e)); }
  }, []);
  useEffect(() => {
    void load();
    const subscription = subscribe('state-changed', () => { void load(); });
    return () => { void subscription.then(unlisten => unlisten()); };
  }, [load]);
  const save = useCallback(async (preferences: Preferences) => {
    await command('save_preferences', { preferences }); await load();
  }, [load]);
  const notify = useCallback(async (old: ProviderQuota | undefined, next: ProviderQuota) => {
    if (!native) return;
    for (const alert of notificationRules(old, next, latest.current.preferences.alerts)) pendingAlerts.current.set(alert.key, alert);
    for (const alert of pendingAlerts.current.values()) {
      try { await command('send_alert', { ...alert }); pendingAlerts.current.delete(alert.key); } catch (e) { setError(`Notification: ${String(e)}`); }
    }
  }, []);
  const sync = useCallback(async () => {
    if (running.current || !native) return;
    running.current = true; setBusy(true); setError('');
    try {
      for (const adapter of adapters) {
        const config = latest.current.preferences.providers[adapter.id];
        if (!config.enabled || config.manualWindows?.length || !config.endpoint) continue;
        const previous = effective(latest.current, adapter.id);
        let next: ProviderQuota;
        try {
          const data = await command<unknown>('sync_provider', { id: adapter.id, target: adapter.target, endpoint: config.endpoint });
          next = { ...normalized(adapter, data, config.mappings), resetBank: config.resetBank, renewsAt: config.renewsAt };
        } catch (e) {
          const message = String(e);
          next = { ...previous, status: /401|403|expired|login/i.test(message) ? 'expired' : 'error' };
          setError(`${adapter.name}: ${message}`);
        }
        await command('save_quota', { quota: next });
        await notify(previous, next);
      }
      await load();
    } catch (e) { setError(String(e)); }
    finally { running.current = false; setBusy(false); }
  }, [load, notify]);
  const minutes = snapshot.preferences.syncMinutes;
  useEffect(() => {
    if (!engine || !ready || !native) return;
    void sync();
    const id = setInterval(() => { void sync(); }, Math.max(1, minutes) * 60_000);
    const sub = subscribe('sync-requested', () => { void sync(); });
    return () => { clearInterval(id); void sub.then(f => f()); };
  }, [engine, ready, minutes, sync]);
  useEffect(() => {
    if (!engine || !native) return;
    const sub = listen<string>('native-error', event => setError(event.payload));
    // Keep the one lightweight widget document active when hidden in the tray.
    // Sync workers are still destroyed after each request.
    const abort = new AbortController();
    if (navigator.locks) void navigator.locks.request('quota-widget-scheduler', { signal: abort.signal }, () => new Promise<void>(resolve => abort.signal.addEventListener('abort', () => resolve(), { once: true }))).catch(() => {});
    return () => { abort.abort(); void sub.then(f => f()); };
  }, [engine]);
  useEffect(() => {
    if (!engine || !ready) return;
    const tick = () => {
      const state = latest.current;
      for (const a of adapters) {
        const q = effective(state, a.id);
        if (q.enabled) void notify(observed.current[a.id], q);
        observed.current[a.id] = q;
      }
    };
    tick(); const interval = setInterval(tick, 60_000);
    return () => clearInterval(interval);
  }, [engine, ready, snapshot, notify]);
  return { snapshot, ready, error, setError, busy, save, sync, load };
}
