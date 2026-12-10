import { describe, expect, it, vi } from 'vitest';
import script from '../../src-tauri/src/flow_worker.js?raw';

const rpcUrl = 'https://flow.google.com/_/AiSandboxAngularFrontend/data/batchexecute?rpcids=nzlxg';
const wire = (payload: unknown, rpc = 'nzlxg') => `)]}'\n123\n${JSON.stringify([['wrb.fr', rpc, JSON.stringify(payload)]])}\n`;
function host(body: string, status = 200, origin = 'https://flow.google.com') {
  let result: URL | undefined;
  let deadline = () => {};
  const fetch = vi.fn(async (_input: RequestInfo | URL) => new Response(body, { status }));
  const window = { fetch, top: undefined as unknown };
  window.top = window;
  class XHR {
    status = status; responseType = ''; responseText = body;
    listener = () => {};
    open() {}
    addEventListener(_name: string, listener: () => void) { this.listener = listener; }
  }
  new Function('window', 'location', 'XMLHttpRequest', '__quota_config', 'setTimeout', 'clearTimeout', script)(
    window, { origin, replace: (value: string) => { result = new URL(value); } }, XHR,
    { provider: 'google_flow', origin: 'https://flow.google.com', endpoint: '/__quota/flow-credits', nonce: 'test-nonce' },
    (callback: () => void) => { deadline = callback; }, () => {},
  );
  return { window, fetch, XHR, result: () => result, expire: () => deadline() };
}
describe('Flow page balance observer', () => {
  it('only observes the page request, preserves its response, and returns no credentials', async () => {
    const h = host(wire([50, 3, 8, 1, null, 50]));
    expect(h.fetch).not.toHaveBeenCalled();
    const response = await h.window.fetch(rpcUrl);
    expect(await response.text()).toContain('nzlxg');
    await vi.waitFor(() => expect(h.result()).toBeDefined());
    expect(h.result()!.searchParams.get('nonce')).toBe('test-nonce');
    expect(JSON.parse(h.result()!.searchParams.get('data')!)).toEqual({ remainingCredits: 50, source: 'flow.google.com:nzlxg' });
    expect(h.window.fetch).toBe(h.fetch);
  });
  for (const [payload, balance] of [[[0, 3, 8, 1, null, 0], 0], [[null, 3, 8, 1, null, null], 0], [[null, 3, 8, 1, null, 25], 25]] as const) {
    it(`reads XHR balance ${JSON.stringify(payload)}`, () => {
      const h = host(wire(payload)); const xhr = new h.XHR();
      (xhr.open as (...args: unknown[]) => void)('POST', rpcUrl); xhr.listener();
      expect(JSON.parse(h.result()!.searchParams.get('data')!).remainingCredits).toBe(balance);
    });
  }
  for (const payload of [[], [null], ['50'], [-1], {}]) it(`rejects malformed balance ${JSON.stringify(payload)}`, () => {
    const h = host(wire(payload)); const xhr = new h.XHR();
    (xhr.open as (...args: unknown[]) => void)('POST', rpcUrl); xhr.listener();
    expect(h.result()!.searchParams.get('error')).toContain('changed its credit response');
  });
  it('ignores other RPCs and reports a bounded timeout', () => {
    const h = host(wire([999], 'other')); const xhr = new h.XHR();
    (xhr.open as (...args: unknown[]) => void)('POST', rpcUrl); xhr.listener();
    expect(h.result()).toBeUndefined(); h.expire();
    expect(h.result()!.searchParams.get('error')).toContain('without a readable credit balance');
  });
  it('rejects oversized replies', () => {
    const h = host('x'.repeat(262145)); const xhr = new h.XHR();
    (xhr.open as (...args: unknown[]) => void)('POST', rpcUrl); xhr.listener();
    expect(h.result()!.searchParams.get('error')).toContain('size limit');
  });
  for (const status of [401, 403]) it(`surfaces session error ${status} without response contents`, () => {
    const h = host('private', status); const xhr = new h.XHR();
    (xhr.open as (...args: unknown[]) => void)('POST', rpcUrl); xhr.listener();
    expect(h.result()!.searchParams.get('error')).toContain(`${status}:`);
    expect(h.result()!.href).not.toContain('private');
  });
  it('does not install on a Google sign-in origin', () => {
    const h = host('', 200, 'https://accounts.google.com');
    expect(h.window.fetch).toBe(h.fetch); h.expire(); expect(h.result()).toBeUndefined();
  });
});
