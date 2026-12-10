import { describe, expect, it } from 'vitest';
import script from '../../src-tauri/src/worker.js?raw';

// Exercise the real injected worker source with a small, deterministic host.
async function run(respond: (url: string, options: RequestInit) => Response | Promise<Response>, endpoint = 'https://claude.ai/api/usage', origin = 'https://claude.ai', cookie = '', provider = 'claude') {
  let complete!: (value: URL) => void;
  const result = new Promise<URL>(resolve => { complete = resolve; });
  const requests: string[] = [];
  const window: Record<string, unknown> = {};
  window.top = window;
  const location = { origin, replace: (value: string) => complete(new URL(value)) };
  const config = { origin: provider === 'chatgpt' ? 'https://chatgpt.com' : 'https://claude.ai', endpoint, nonce: 'unique-request', provider };
  const fetch = async (url: string, options: RequestInit) => {
    expect(options.credentials).toBe('include'); expect(options.redirect).toBe('error');
    requests.push(url); return respond(url, options);
  };
  new Function('__quota_config', 'window', 'location', 'document', 'fetch', script)(config, window, location, { readyState: 'complete', cookie }, fetch);
  return { result, requests, window };
}
describe('injected wake/fetch worker', () => {
  it('sends bounded JSON to the intercepted destination with its nonce', async () => {
    const { result } = await run(() => Response.json({ remaining: 71 }));
    const url = await result;
    expect(url.origin).toBe('https://quota.local'); expect(url.pathname).toBe('/sync');
    expect(url.searchParams.get('nonce')).toBe('unique-request'); expect(JSON.parse(url.searchParams.get('data')!)).toEqual({ remaining: 71 });
  });
  for (const status of [401, 403]) it(`reports ${status} as expired rather than exposing response contents`, async () => {
    const { result } = await run(() => new Response('private content', { status }));
    const url = await result; expect(url.searchParams.get('error')).toContain(`${status}: session expired`); expect(url.toString()).not.toContain('private content');
  });
  it('rejects an HTML challenge page', async () => {
    const { result } = await run(() => new Response('<html>challenge</html>', { headers: { 'content-type': 'text/html' } }));
    expect((await result).searchParams.get('error')).toContain('instead of JSON');
  });
  it('rejects oversized responses', async () => {
    const { result } = await run(() => Response.json({ data: 'x'.repeat(262145) }));
    expect((await result).searchParams.get('error')).toContain('256 KiB');
  });
  it('refuses ambiguous organization selection', async () => {
    const { result, requests } = await run(() => Response.json([{ uuid: 'one' }, { uuid: 'two' }]), 'https://claude.ai/api/organizations/{organization_id}/usage');
    expect((await result).searchParams.get('error')).toContain('Choose a Claude workspace'); expect(requests).toEqual(['/api/organizations']);
  });
  it('discovers a single organization before fetching usage', async () => {
    const { result, requests } = await run(url => Response.json(url === '/api/organizations' ? [{ uuid: 'one' }] : { remaining: 42 }), 'https://claude.ai/api/organizations/%7Borganization_id%7D/usage');
    expect((await result).searchParams.has('data')).toBe(true); expect(requests[1]).toBe('https://claude.ai/api/organizations/one/usage');
  });
  it('selects the Claude subscription workspace instead of an API-only organization', async () => {
    const orgs = [{ uuid: 'api-org', capabilities: ['api'] }, { uuid: 'chat-org', capabilities: ['claude_max', 'chat'] }];
    const { result, requests } = await run(url => Response.json(url === '/api/organizations' ? orgs : { five_hour: { utilization: 29 } }), 'https://claude.ai/api/organizations/{organization_id}/usage');
    expect((await result).searchParams.has('data')).toBe(true);
    expect(requests[1]).toBe('https://claude.ai/api/organizations/chat-org/usage');
  });
  it('uses the active workspace only if it belongs to the returned chat workspaces', async () => {
    const orgs = [{ uuid: 'personal', capabilities: ['chat'] }, { uuid: 'team', capabilities: ['chat'] }];
    const { result, requests } = await run(url => Response.json(url === '/api/organizations' ? orgs : { remaining: 42 }), 'https://claude.ai/api/organizations/{organization_id}/usage', 'https://claude.ai', 'other=value; lastActiveOrg=team');
    expect((await result).searchParams.has('data')).toBe(true);
    expect(requests[1]).toBe('https://claude.ai/api/organizations/team/usage');
  });
  it('does not trust an active-workspace cookie that names an unrelated organization', async () => {
    const orgs = [{ uuid: 'personal', capabilities: ['chat'] }, { uuid: 'team', capabilities: ['chat'] }];
    const { result, requests } = await run(() => Response.json(orgs), 'https://claude.ai/api/organizations/{organization_id}/usage', 'https://claude.ai', 'lastActiveOrg=unrelated');
    expect((await result).searchParams.get('error')).toContain('Choose a Claude workspace');
    expect(requests).toHaveLength(1);
  });
  it('supports a wrapped organization response and ignores an active API organization', async () => {
    const data = { organizations: [{ uuid: 'api-org', capabilities: ['api'] }, { uuid: 'chat-org', capabilities: ['chat'] }] };
    const { result, requests } = await run(url => Response.json(url === '/api/organizations' ? data : { remaining: 42 }), 'https://claude.ai/api/organizations/{organization_id}/usage', 'https://claude.ai', 'lastActiveOrg=api-org');
    expect((await result).searchParams.has('data')).toBe(true); expect(requests[1]).toContain('/chat-org/usage');
  });
  it('never queries subscription usage for an API-only organization', async () => {
    const { result, requests } = await run(() => Response.json([{ uuid: 'api-org', capabilities: ['api'] }]), 'https://claude.ai/api/organizations/{organization_id}/usage');
    expect((await result).searchParams.get('error')).toContain('No Claude chat workspace'); expect(requests).toHaveLength(1);
  });
  it('distinguishes changed JSON from an ambiguous workspace choice', async () => {
    const { result } = await run(() => Response.json({ unexpected: true }), 'https://claude.ai/api/organizations/{organization_id}/usage');
    expect((await result).searchParams.get('error')).toContain('unfamiliar workspace list');
  });
  it('does not fetch on a different origin after an authentication redirect', async () => {
    const { requests, window } = await run(() => { throw new Error('Must not fetch'); }, undefined, 'https://accounts.google.com');
    expect(requests).toHaveLength(0); expect(window.__quotaWorkerStarted).toBeUndefined();
  });
  it('uses the ChatGPT web session for authenticated quota reads without returning credentials', async () => {
    const { result, requests } = await run((url, options) => {
      const headers = options.headers as Record<string, string>;
      if (url === '/api/auth/session') { expect(headers.Authorization).toBeUndefined(); return Response.json({ accessToken: 'test-token', account: { id: 'test-account' } }); }
      expect(headers.Authorization).toBe('Bearer test-token'); expect(headers['ChatGPT-Account-Id']).toBe('test-account');
      return Response.json({ rate_limit: { primary_window: { used_percent: 29 } } });
    }, 'https://chatgpt.com/backend-api/wham/usage', 'https://chatgpt.com', '', 'chatgpt');
    const url = await result;
    expect(requests).toEqual(['/api/auth/session', 'https://chatgpt.com/backend-api/wham/usage']);
    expect(url.searchParams.has('data')).toBe(true); expect(url.toString()).not.toContain('test-token'); expect(url.toString()).not.toContain('test-account');
  });
  it('reports expired ChatGPT sign-in before requesting quota with a missing token', async () => {
    const { result, requests } = await run(() => Response.json({}), 'https://chatgpt.com/backend-api/wham/usage', 'https://chatgpt.com', '', 'chatgpt');
    expect((await result).searchParams.get('error')).toContain('401: ChatGPT session expired'); expect(requests).toHaveLength(1);
  });
  it('never reads or forwards a ChatGPT token for a cross-origin endpoint override', async () => {
    const { result, requests } = await run(() => { throw new Error('Should never fetch'); }, 'https://other.example/backend-api/usage', 'https://chatgpt.com', '', 'chatgpt');
    expect((await result).searchParams.get('error')).toContain('own HTTPS origin'); expect(requests).toHaveLength(0);
  });
  it('derives the optional workspace header from session token claims inside the worker', async () => {
    const claims = btoa(JSON.stringify({ 'https://api.openai.com/auth': { chatgpt_account_id: 'workspace-123' } }));
    const token = `header.${claims}.signature`;
    const { result } = await run((url, options) => {
      if (url === '/api/auth/session') return Response.json({ accessToken: token });
      expect((options.headers as Record<string, string>)['ChatGPT-Account-Id']).toBe('workspace-123'); return Response.json({ rate_limit: {} });
    }, 'https://chatgpt.com/backend-api/wham/usage', 'https://chatgpt.com', '', 'chatgpt');
    expect((await result).toString()).not.toContain(token);
  });
});
