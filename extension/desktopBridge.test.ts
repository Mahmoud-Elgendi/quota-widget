import { afterEach, describe, expect, it, vi } from 'vitest';
import { adapterById } from '../src/adapters';
import { BRIDGE, pairDesktop, pumpDesktop, validatedJob } from './desktopBridge';
afterEach(() => vi.unstubAllGlobals());
const key = '00000000-0000-4000-8000-000000000001';
function chromeMock() {
  const data: Record<string, unknown> = {};
  const local = { get: vi.fn(async (key: string) => ({ [key]: data[key] })), set: vi.fn(async (v: Record<string, unknown>) => { Object.assign(data, v); }), setAccessLevel: vi.fn(async () => {}) };
  vi.stubGlobal('chrome', { runtime: { id: 'abcdefghijklmnopabcdefghijklmnop' }, storage: { local } }); return { data, local };
}
describe('authenticated desktop browser transport', () => {
  it.each(['claude', 'chatgpt', 'cursor', 'magnific', 'midjourney', 'google_flow'] as const)('accepts only %s’s own origin', id => {
    expect(validatedJob({ key, id, endpoint: '/api/usage' }).endpoint).toBe(`${new URL(adapterById[id].target).origin}/api/usage`);
    expect(() => validatedJob({ key, id, endpoint: 'https://attacker.example/steal' })).toThrow(/origin/);
  });
  it('refuses API key, malformed and unregistered jobs', () => {
    for (const job of [{ key, id: 'elevenlabs', endpoint: '/usage' }, { key, id: 'unknown', endpoint: '/usage' }, { key: '../path', id: 'claude', endpoint: '/usage' }]) expect(() => validatedJob(job)).toThrow();
  });
  it('pairs once and stores only a desktop pairing credential in trusted local storage', async () => {
    const c = chromeMock(); const request = vi.fn(async (_url: string, _options: RequestInit) => new Response(JSON.stringify({ token: 'a'.repeat(64), provider: 'claude' }))); vi.stubGlobal('fetch', request);
    await pairDesktop('b'.repeat(32), 'claude');
    expect(request.mock.calls[0][0]).toBe(`${BRIDGE}/pair`);
    expect(c.local.setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' });
    expect(c.data['quota-desktop-pairing-v1']).toEqual({ token: 'a'.repeat(64), profile: expect.stringMatching(/^[a-f0-9-]{36}$/) });
  });
  it('does not store a refused or mismatched pairing', async () => {
    const c = chromeMock(); vi.stubGlobal('fetch', vi.fn(async () => new Response('expired', { status: 401 })));
    await expect(pairDesktop('b'.repeat(32), 'claude')).rejects.toThrow(/expired/);
    expect(c.local.set).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'a'.repeat(64), provider: 'chatgpt' }))));
    await expect(pairDesktop('b'.repeat(32), 'claude')).rejects.toThrow(/Unexpected/);
    expect(c.local.set).not.toHaveBeenCalled();
  });
  it('returns browser usage to the pending desktop job, never a separate WebView', async () => {
    const c = chromeMock(); c.data['quota-desktop-pairing-v1'] = { token: 'a'.repeat(64) };
    let polled = false; let result: unknown;
    vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
      if (url.endsWith('/result')) { result = JSON.parse(options.body as string); return new Response(null, { status: 204 }); }
      if (polled) throw new Error('Stop test poll'); polled = true;
      return new Response(JSON.stringify({ job: { key, id: 'claude', endpoint: '/api/usage' } }));
    }));
    const browserFetch = vi.fn(async () => ({ five_hour: { utilization: 29 } }));
    await pumpDesktop(browserFetch);
    expect(browserFetch).toHaveBeenCalledExactlyOnceWith('claude', 'https://claude.ai/api/usage');
    expect(result).toEqual({ key, data: { five_hour: { utilization: 29 } } });
  });
  it('does not erase pairing when the desktop is closed', async () => {
    const c = chromeMock(); c.data['quota-desktop-pairing-v1'] = { token: 'a'.repeat(64) };
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('Connection refused'); }));
    const browserFetch = vi.fn(); await pumpDesktop(browserFetch);
    expect(browserFetch).not.toHaveBeenCalled(); expect(c.data['quota-desktop-pairing-v1']).toBeDefined();
  });
});
