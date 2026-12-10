(() => {
  if (window !== window.top || location.origin !== __quota_config.origin || window.__quotaWorkerStarted) return;
  window.__quotaWorkerStarted = true;
  const finish = (key, value) => {
    const url = new URL('https://quota.local/sync');
    url.searchParams.set('nonce', __quota_config.nonce);
    url.searchParams.set(key, value);
    location.replace(url.href);
  };
  const get = async (url, headers = {}) => {
    const resolved = new URL(url, __quota_config.origin);
    if (resolved.origin !== __quota_config.origin || resolved.protocol !== 'https:') throw new Error('Provider request must stay on its own HTTPS origin.');
    const response = await fetch(url, { credentials: 'include', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(16000), headers: { Accept: 'application/json', ...headers } });
    if (response.status === 401 || response.status === 403) throw new Error(`${response.status}: session expired or a browser challenge requires reconnecting`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (!response.headers.get('content-type')?.includes('json')) throw new Error('Endpoint returned a page instead of JSON. Check login and endpoint.');
    const reader = response.body.getReader();
    let text = ''; let size = 0; const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length; if (size > 262144) { await reader.cancel(); throw new Error('Response exceeds 256 KiB limit'); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode(); return JSON.parse(text);
  };
  async function start() {
    try {
      let endpoint = __quota_config.endpoint;
      if (endpoint.includes('{organization_id}') || endpoint.includes('%7Borganization_id%7D')) {
        const payload = await get('/api/organizations');
        const organizations = Array.isArray(payload) ? payload : payload?.organizations ?? payload?.data;
        if (!Array.isArray(organizations)) throw new Error('Claude returned an unfamiliar workspace list. Open Claude workspace settings to retry discovery.');
        const valid = organizations.filter(org => org && typeof org.uuid === 'string' && org.uuid.length > 0);
        const chat = valid.filter(org => Array.isArray(org.capabilities) && org.capabilities.includes('chat'));
        // Explicit API-only organizations cannot provide a Claude subscription quota.
        // Legacy responses without capabilities remain usable when unambiguous.
        const candidates = chat.length ? chat : valid.filter(org => !Array.isArray(org.capabilities));
        if (!candidates.length) throw new Error('No Claude chat workspace was found for this account. Check that you signed in to your subscription account.');
        let active = '';
        try {
          const cookie = String(document.cookie ?? '').split(';').map(part => part.trim()).find(part => part.startsWith('lastActiveOrg='));
          if (cookie) active = decodeURIComponent(cookie.slice('lastActiveOrg='.length));
        } catch { /* Missing or inaccessible active-workspace hint is not an auth failure. */ }
        const organization = candidates.find(org => org.uuid === active) ?? (candidates.length === 1 ? candidates[0] : undefined);
        if (!organization) throw new Error('Choose a Claude workspace using Find workspaces in Claude settings or the connection wizard. No organization ID needs to be copied.');
        endpoint = endpoint.replace(/\{organization_id\}|%7Borganization_id%7D/g, encodeURIComponent(organization.uuid));
      }
      let headers = {};
      const requestURL = new URL(endpoint, __quota_config.origin);
      if (__quota_config.provider === 'chatgpt' && __quota_config.origin === 'https://chatgpt.com' && requestURL.origin === __quota_config.origin && requestURL.pathname.startsWith('/backend-api/')) {
        // The web session provides a short-lived bearer token. It stays inside this
        // provider WebView; only the usage response crosses the navigation bridge.
        const session = await get('/api/auth/session');
        const token = session?.accessToken;
        if (typeof token !== 'string' || !token || /[\r\n]/.test(token)) throw new Error('401: ChatGPT session expired. Sign in again inside the desktop app.');
        headers = { Authorization: `Bearer ${token}` };
        let accountId = typeof session.account?.id === 'string' ? session.account.id : undefined;
        if (!accountId) {
          try {
            const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
            const claims = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
            accountId = claims['https://api.openai.com/auth']?.chatgpt_account_id;
          } catch { /* Workspace header is optional when the session has no account hint. */ }
        }
        if (typeof accountId === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(accountId)) headers['ChatGPT-Account-Id'] = accountId;
      }
      const result = JSON.stringify(await get(endpoint, headers));
      if (result.length > 262144) throw new Error('Response is too large');
      finish('data', result);
    } catch (error) { finish('error', error instanceof Error ? error.message : 'Provider sync failed'); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void start(), { once: true });
  else void start();
})();
