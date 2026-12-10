// Serialized by chrome.scripting: keep all dependencies inside this function.
export async function pageFetch(endpoint: string, id: string, workspaces = false): Promise<{ data?: unknown; error?: string }> {
  try {
    async function get(path: string, headers: Record<string, string> = {}) {
      const url = new URL(path, location.origin);
      if (url.origin !== location.origin || url.protocol !== 'https:' || url.username || url.password) throw new Error('Provider endpoint must use the same HTTPS origin.');
      const response = await fetch(url, { credentials: 'include', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000), headers: { Accept: 'application/json', ...headers } });
      if (response.status === 401 || response.status === 403) throw new Error(`${response.status}: Sign in or complete the browser challenge, then retry.`);
      if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}.`);
      if (!response.headers.get('content-type')?.includes('json') || !response.body) throw new Error('The provider returned a page instead of JSON. Check sign-in and endpoint.');
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let text = ''; let size = 0;
      while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 262144) { await reader.cancel(); throw new Error('Provider response exceeds 256 KiB.'); } text += decoder.decode(value, { stream: true }); }
      return JSON.parse(text + decoder.decode());
    }
    if (id === 'claude' && (workspaces || /\{organization_id\}|%7Borganization_id%7D/.test(endpoint))) {
      const payload = await get('/api/organizations');
      const orgs = Array.isArray(payload) ? payload : payload?.organizations ?? payload?.data;
      if (!Array.isArray(orgs)) throw new Error('Claude returned an unfamiliar workspace list.');
      const valid = orgs.filter(o => o && typeof o.uuid === 'string' && o.uuid.length > 0);
      const chat = valid.filter(o => Array.isArray(o.capabilities) && o.capabilities.includes('chat'));
      const candidates = chat.length ? chat : valid.filter(o => !Array.isArray(o.capabilities));
      if (!candidates.length) throw new Error('No Claude subscription workspace found.');
      if (workspaces) return { data: candidates.map(o => ({ id: o.uuid, name: typeof o.name === 'string' ? o.name.slice(0, 100) : 'Claude workspace' })) };
      let active = ''; try { active = decodeURIComponent(document.cookie.split(';').map(s => s.trim()).find(s => s.startsWith('lastActiveOrg='))?.slice(14) ?? ''); } catch { /* Optional hint. */ }
      const org = candidates.find(o => o.uuid === active) ?? (candidates.length === 1 ? candidates[0] : undefined);
      if (!org) throw new Error('Choose a Claude workspace using Find workspaces below.');
      endpoint = endpoint.replace(/\{organization_id\}|%7Borganization_id%7D/g, encodeURIComponent(org.uuid));
    }
    const headers: Record<string, string> = {};
    if (id === 'chatgpt' && new URL(endpoint).pathname.startsWith('/backend-api/')) {
      const session = await get('/api/auth/session'); const token = session?.accessToken;
      if (typeof token !== 'string' || !token || /[\r\n]/.test(token)) throw new Error('401: Sign in to ChatGPT in this Chrome profile.');
      headers.Authorization = `Bearer ${token}`;
      let account = session.account?.id;
      if (!account) { try { const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); account = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')))['https://api.openai.com/auth']?.chatgpt_account_id; } catch { /* Optional workspace header. */ } }
      if (typeof account === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(account)) headers['ChatGPT-Account-Id'] = account;
    }
    // Reject accidental auth/session endpoint overrides before crossing the page
    // boundary. The internal session request above is never returned.
    const data = await get(endpoint, headers);
    function inspect(value: unknown, depth = 0) {
      if (depth > 30) throw new Error('Provider response is nested too deeply.');
      if (!value || typeof value !== 'object') return;
      for (const [key, child] of Object.entries(value)) {
        if (/^(access_?token|refresh_?token|id_?token|api_?key|authorization|cookies?|password|secret)$/i.test(key)) throw new Error('This endpoint returns credentials. Choose a read-only quota endpoint instead.');
        inspect(child, depth + 1);
      }
    }
    inspect(data);
    return { data };
  } catch (e) { return { error: e instanceof Error ? e.message.slice(0, 300) : 'Quota fetch failed.' }; }
}
