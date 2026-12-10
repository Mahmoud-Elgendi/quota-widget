(() => {
  if (__quota_config.provider !== 'google_flow' || __quota_config.origin !== 'https://flow.google.com' || window !== window.top || location.origin !== __quota_config.origin || window.__quotaWorkerStarted) return;
  if (new URL(__quota_config.endpoint, __quota_config.origin).pathname !== '/__quota/flow-credits') return;
  window.__quotaWorkerStarted = true;
  // Observe the page's own read-only balance reply. Do not replay Google's RPC,
  // request credentials, click the UI, or issue generation requests.
  const RPC = 'nzlxg';
  const MAX_BYTES = 262144;
  const originalFetch = window.fetch;
  const originalOpen = XMLHttpRequest.prototype.open;
  let finished = false;
  let timer;
  const finish = (kind, value) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    window.fetch = originalFetch;
    XMLHttpRequest.prototype.open = originalOpen;
    const url = new URL('https://quota.local/sync');
    url.searchParams.set('nonce', __quota_config.nonce);
    url.searchParams.set(kind, value);
    location.replace(url.href);
  };
  const fail = message => finish('error', message);
  const isBalanceRequest = input => {
    try {
      const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.origin);
      return url.origin === location.origin && url.pathname === '/_/AiSandboxAngularFrontend/data/batchexecute' && (!url.searchParams.has('rpcids') || url.searchParams.get('rpcids').split(',').includes(RPC));
    } catch { return false; }
  };
  const readBalance = payload => {
    if (!Array.isArray(payload)) throw new Error('Flow changed its credit response format. Your previous balance has been kept.');
    const valid = value => Number.isSafeInteger(value) && value >= 0;
    if (valid(payload[0])) return payload[0];
    if (valid(payload[5])) return payload[5];
    // Measured zero-balance encoding: both balance slots are null, with the
    // expected numeric metadata between them. Missing fields are never zero.
    if (payload.length >= 6 && payload[0] === null && payload[5] === null && payload.slice(1, 4).every(Number.isInteger)) return 0;
    throw new Error('Flow changed its credit response format. Your previous balance has been kept.');
  };
  const inspect = text => {
    if (finished) return;
    if (typeof text !== 'string' || text.length > MAX_BYTES) { fail('Flow credit response exceeded the size limit.'); return; }
    let visited = 0;
    const visit = (node, depth = 0) => {
      if (!Array.isArray(node) || finished || depth > 20 || ++visited > 20000) return;
      if (node[0] === 'wrb.fr' && node[1] === RPC) {
        try {
          if (node[2] === null) {
            if (Array.isArray(node[5]) && node[5][0] === 16) { fail('401: Google Flow app sync session expired. Use in-app sign-in for quota sync, then retry.'); return; }
            fail('Google Flow could not provide a credit balance for this account. Check account access in the app sync window.'); return;
          }
          const balance = readBalance(typeof node[2] === 'string' ? JSON.parse(node[2]) : undefined);
          finish('data', JSON.stringify({ remainingCredits: balance, source: 'flow.google.com:nzlxg' }));
        } catch { fail('Flow changed its credit response format. Your previous balance has been kept.'); }
        return;
      }
      for (const child of node) visit(child, depth + 1);
    };
    // Google's response has an anti-XSSI line and byte-count lines between
    // compact JSON frames. Only the named credit frame is inspected.
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line.startsWith('[')) continue;
      try { visit(JSON.parse(line)); } catch { /* Ignore framing, not quota data. */ }
    }
  };
  const inspectFetch = async response => {
    if (finished) return;
    if (response.status === 401 || response.status === 403) { fail(`${response.status}: Google Flow app sync session needs attention. Use in-app sign-in for quota sync.`); return; }
    if (!response.ok || !response.body) return;
    const reader = response.body.getReader();
    const decoder = new TextDecoder(); let size = 0; let text = '';
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) { void reader.cancel().catch(() => {}); fail('Flow credit response exceeded the size limit.'); return; }
        text += decoder.decode(value, { stream: true });
      }
      inspect(text + decoder.decode());
    } catch { /* Rust's deadline still destroys a stalled worker. */ }
  };
  window.fetch = function (...args) {
    const promise = originalFetch.apply(this, args);
    if (isBalanceRequest(args[0])) void promise.then(response => inspectFetch(response.clone())).catch(() => {});
    return promise;
  };
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (isBalanceRequest(url)) this.addEventListener('load', () => {
      if (finished) return;
      if (this.status === 401 || this.status === 403) { fail(`${this.status}: Google Flow app sync session needs attention. Use in-app sign-in for quota sync.`); return; }
      try { if (this.status >= 200 && this.status < 300 && (!this.responseType || this.responseType === 'text')) inspect(this.responseText); } catch { /* Leave the original response available to Flow. */ }
    }, { once: true });
    return originalOpen.call(this, method, url, ...rest);
  };
  timer = setTimeout(() => fail('Flow loaded without a readable credit balance. Open Flow in the in-app sync window to check account access, then retry.'), 18000);
})();
