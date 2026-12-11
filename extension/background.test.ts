import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshState } from './model';
import type { ExtensionState } from './model';
import { adapterById } from '../src/adapters';
import type { ProviderId } from '../src/types/quota';
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
async function worker(id: ProviderId = 'claude', response: unknown = { data: { five_hour: { utilization: 25 } } }) {
  vi.resetModules();
  const state = freshState(); state.preferences.providers[id].enabled = true;
  const local: Record<string, unknown> = { 'quota-extension-v1': state }; const session: Record<string, unknown> = {};
  function store(data: Record<string, unknown>) { return { get: vi.fn(async (key: string) => ({ [key]: structuredClone(data[key]) })), set: vi.fn(async (values: Record<string, unknown>) => { Object.assign(data, structuredClone(values)); }), remove: vi.fn(async (key: string) => { delete data[key]; }), setAccessLevel: vi.fn(async () => {}) }; }
  let receive!: (message: unknown, sender: chrome.runtime.MessageSender, reply: (value: unknown) => void) => boolean;
  const event = () => ({ addListener: vi.fn(), removeListener: vi.fn() });
  const mock = {
    runtime: { id: 'test-extension', getURL: (path: string) => `chrome-extension://test-extension/${path}`, onMessage: { addListener: (fn: typeof receive) => { receive = fn; } }, onInstalled: event(), onStartup: event() },
    storage: { local: store(local), session: store(session) },
    permissions: { contains: vi.fn(async () => true), remove: vi.fn(async () => true) },
    tabs: { create: vi.fn(async () => ({ id: 42 })), get: vi.fn(async () => ({ id: 42, status: 'complete', url: adapterById[id].target })), remove: vi.fn(async () => {}), onUpdated: event(), onRemoved: event() },
    scripting: { executeScript: vi.fn(async () => [{ result: response }]), getRegisteredContentScripts: vi.fn(async () => []), registerContentScripts: vi.fn(async () => {}), unregisterContentScripts: vi.fn(async () => {}) },
    alarms: { get: vi.fn(async () => undefined), create: vi.fn(async () => {}), onAlarm: event() }, notifications: { create: vi.fn(async () => 'id') },
  };
  vi.stubGlobal('chrome', mock); await import('./background');
  const sender = { id: 'test-extension', url: 'chrome-extension://test-extension/popup.html' };
  const send = (message: unknown, from = sender): Promise<{ ok: boolean; data?: ExtensionState; error?: string }> => new Promise(resolve => {
    if (!receive(message, from, value => resolve(value as { ok: boolean; data?: ExtensionState; error?: string }))) resolve({ ok: false, error: 'rejected' });
  });
  return { mock, local, send, receive, state: () => local['quota-extension-v1'] as ExtensionState };
}
describe('extension background lifecycle', () => {
  it.each(['claude', 'chatgpt', 'cursor', 'magnific', 'midjourney', 'google_flow'] as const)('services desktop %s checks in the paired browser profile', async id => {
    const w = await worker(id, { data: { remaining: 71 } });
    w.local['quota-desktop-pairing-v1'] = { token: 'a'.repeat(64) };
    const key = '00000000-0000-4000-8000-000000000001'; let polled = false; let result: unknown;
    vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
      if (url.endsWith('/result')) { result = JSON.parse(options.body as string); return new Response(null, { status: 204 }); }
      if (polled) throw new Error('End poll'); polled = true;
      return new Response(JSON.stringify({ job: { key, id, endpoint: '/api/test-usage' } }));
    }));
    const alarm = w.mock.alarms.onAlarm.addListener.mock.calls[0][0] as (v: { name: string }) => void;
    alarm({ name: 'quota-desktop' });
    await vi.waitFor(() => expect(result).toEqual({ key, data: { remaining: 71 } }));
    expect(w.mock.scripting.executeScript).toHaveBeenCalledWith(expect.objectContaining({ world: 'MAIN', target: { tabId: 42 } }));
    expect(w.mock.tabs.create).toHaveBeenCalledWith({ url: adapterById[id].target, active: false });
    expect(w.mock.tabs.remove).toHaveBeenCalledExactlyOnceWith(42);
  });
  it('normalizes quota and closes only its temporary tab after success', async () => {
    const w = await worker(); const result = await w.send({ type: 'sync', id: 'claude' });
    expect(result.ok).toBe(true); expect(w.state().quotas.claude?.windows[0].remaining).toBe(75);
    expect(w.mock.tabs.create).toHaveBeenCalledWith({ url: 'https://claude.ai', active: false });
    expect(w.mock.tabs.remove).toHaveBeenCalledExactlyOnceWith(42);
    expect(w.mock.scripting.executeScript.mock.calls[0]).toBeDefined();
  });
  it('keeps last successful quota and closes its tab after expired sign-in', async () => {
    const w = await worker('claude', { error: '401: Sign in again' });
    w.state().quotas.claude = { id: 'claude', name: 'Claude', enabled: true, authMode: 'webview', status: 'connected', windows: [{ id: 'five_hour', label: '5 hours', total: 100, remaining: 70, unit: 'percent' }] };
    const result = await w.send({ type: 'sync', id: 'claude' });
    expect(result.ok).toBe(false); expect(w.state().quotas.claude?.status).toBe('expired'); expect(w.state().quotas.claude?.windows[0].remaining).toBe(70);
    expect(w.mock.tabs.remove).toHaveBeenCalledExactlyOnceWith(42);
  });
  it('destroys a hung Flow tab at the 20-second deadline', async () => {
    vi.useFakeTimers(); const w = await worker('google_flow'); const result = w.send({ type: 'sync', id: 'google_flow' });
    await vi.advanceTimersByTimeAsync(20001);
    expect((await result).error).toContain('timed out'); expect(w.mock.tabs.remove).toHaveBeenCalledExactlyOnceWith(42);
    expect(w.mock.scripting.registerContentScripts).toHaveBeenCalled();
  });
  it('accepts Flow balance only from the pending Flow tab and closes it', async () => {
    vi.useFakeTimers(); const w = await worker('google_flow'); const result = w.send({ type: 'sync', id: 'google_flow' });
    await vi.advanceTimersByTimeAsync(0);
    w.receive({ type: 'flow_result', data: { remainingCredits: 1050 } }, { id: 'test-extension', frameId: 0, tab: { id: 99 } as chrome.tabs.Tab, url: 'https://flow.google.com/' }, () => {});
    expect(w.mock.tabs.remove).not.toHaveBeenCalled();
    w.receive({ type: 'flow_result', data: { remainingCredits: 1050 } }, { id: 'test-extension', frameId: 0, tab: { id: 42 } as chrome.tabs.Tab, url: 'https://flow.google.com/' }, () => {});
    expect((await result).ok).toBe(true); expect(w.state().quotas.google_flow?.windows[0]).toMatchObject({ remaining: 1050, total: 0 });
    expect(w.mock.tabs.remove).toHaveBeenCalledExactlyOnceWith(42);
  });
  it('rejects privileged requests from provider content scripts', async () => {
    const w = await worker(); expect((await w.send({ type: 'key', key: 'secret' }, { id: 'test-extension', url: 'https://claude.ai/' })).ok).toBe(false);
    expect(w.mock.storage.session.set).not.toHaveBeenCalled();
  });
  it('stores API keys only for the browser session and disconnect removes site access', async () => {
    const w = await worker(); expect((await w.send({ type: 'key', key: 'test-secret' })).ok).toBe(true);
    expect(w.mock.storage.session.set).toHaveBeenCalledWith({ elevenlabsKey: 'test-secret' }); expect(JSON.stringify(w.local)).not.toContain('test-secret');
    await w.send({ type: 'disconnect', id: 'elevenlabs' });
    expect(w.mock.storage.session.remove).toHaveBeenCalledWith('elevenlabsKey');
    expect(w.mock.permissions.remove).toHaveBeenCalledWith({ origins: ['https://api.elevenlabs.io/*'] });
  });
  it('never opens automatic tabs for manual tracking', async () => {
    const w = await worker(); w.state().preferences.providers.claude.manualWindows = [{ id: 'm', label: 'Weekly', remaining: 50, total: 100, unit: 'percent' }];
    expect((await w.send({ type: 'sync', id: 'claude' })).ok).toBe(true); expect(w.mock.tabs.create).not.toHaveBeenCalled();
  });
});
