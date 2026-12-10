import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageFetch } from './pageFetch';
afterEach(() => vi.unstubAllGlobals());
function setup(origin: string, respond: (url: string, options: RequestInit) => Response) {
  vi.stubGlobal('location', { origin }); vi.stubGlobal('document', { cookie: '' });
  const fetch = vi.fn(async (url: URL, options: RequestInit) => respond(url.href, options)); vi.stubGlobal('fetch', fetch); return fetch;
}
describe('Chrome page quota fetch', () => {
  it('keeps ChatGPT bearer tokens inside the page and returns only quota', async () => {
    const fetch = setup('https://chatgpt.com', (url, options) => {
      if (url.endsWith('/api/auth/session')) return Response.json({ accessToken: 'private-token', account: { id: 'workspace-1' } });
      expect(options.headers).toMatchObject({ Authorization: 'Bearer private-token', 'ChatGPT-Account-Id': 'workspace-1' });
      expect(options.credentials).toBe('include'); expect(options.redirect).toBe('error');
      return Response.json({ rate_limit: { primary_window: { used_percent: 25 } } });
    });
    const result = await pageFetch('https://chatgpt.com/backend-api/wham/usage', 'chatgpt');
    expect(result.error).toBeUndefined(); expect(JSON.stringify(result)).not.toContain('private-token'); expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('rejects cross-origin endpoints before disclosing session headers', async () => {
    const fetch = setup('https://chatgpt.com', () => Response.json({}));
    expect((await pageFetch('https://evil.example/api', 'chatgpt')).error).toContain('same HTTPS origin'); expect(fetch).not.toHaveBeenCalled();
  });
  it('does not export credentials from accidental auth endpoint overrides', async () => {
    setup('https://chatgpt.com', () => Response.json({ accessToken: 'must-not-export' }));
    const result = await pageFetch('https://chatgpt.com/api/auth/session', 'chatgpt');
    expect(result.error).toContain('returns credentials'); expect(JSON.stringify(result)).not.toContain('must-not-export');
  });
  it('discovers a Claude subscription without selecting an API workspace', async () => {
    const fetch = setup('https://claude.ai', url => url.endsWith('/api/organizations') ? Response.json([{ uuid: 'api', capabilities: ['api'] }, { uuid: 'chat', capabilities: ['chat'], name: 'Personal' }]) : Response.json({ five_hour: { utilization: 25 } }));
    const result = await pageFetch('https://claude.ai/api/organizations/{organization_id}/usage', 'claude');
    expect(result.error).toBeUndefined(); expect(String(fetch.mock.calls[1][0])).toBe('https://claude.ai/api/organizations/chat/usage');
  });
  it('offers workspace names without returning the organization response', async () => {
    setup('https://claude.ai', () => Response.json([{ uuid: 'one', name: 'Personal', capabilities: ['chat'], secret: 'not-needed' }, { uuid: 'two', name: 'Team', capabilities: ['chat'] }]));
    expect((await pageFetch('https://claude.ai/api/organizations/{organization_id}/usage', 'claude')).error).toContain('Choose a Claude workspace');
    expect((await pageFetch('https://claude.ai/api/organizations/{organization_id}/usage', 'claude', true)).data).toEqual([{ id: 'one', name: 'Personal' }, { id: 'two', name: 'Team' }]);
  });
  for (const status of [401, 403]) it(`reports ${status} without returning private contents`, async () => {
    setup('https://claude.ai', () => new Response('private', { status }));
    const result = await pageFetch('https://claude.ai/api/usage', 'claude'); expect(result.error).toContain(`${status}:`); expect(JSON.stringify(result)).not.toContain('private');
  });
  it('rejects HTML and oversized JSON', async () => {
    setup('https://claude.ai', () => new Response('<html/>')); expect((await pageFetch('https://claude.ai/api/usage', 'claude')).error).toContain('instead of JSON');
    setup('https://claude.ai', () => Response.json({ data: 'x'.repeat(262145) })); expect((await pageFetch('https://claude.ai/api/usage', 'claude')).error).toContain('256 KiB');
  });
});
