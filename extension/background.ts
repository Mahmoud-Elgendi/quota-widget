import { adapters, adapterById } from '../src/adapters';
import { normalized } from '../src/adapters/shared';
import type { ProviderId } from '../src/types/quota';
import { displayQuota, endpointFor, hydrate, permission, provider, validateConfig, type ExtensionState } from './model';
import { pageFetch } from './pageFetch';
import { pumpDesktop } from './desktopBridge';
const STORE = 'quota-extension-v1';
type Reply = { data?: unknown; error?: string };
let writes = Promise.resolve();
const inflight = new Map<ProviderId, Promise<unknown>>();
const flowPending = new Map<number, (result: Reply) => void>();
async function read() { return hydrate((await chrome.storage.local.get(STORE))[STORE] as ExtensionState | undefined); }
function update(change: (state: ExtensionState) => void) {
  const next = writes.then(async () => { const state = await read(); change(state); await chrome.storage.local.set({ [STORE]: state }); });
  writes = next.catch(() => {}); return next;
}
async function flowScripts() {
  if (!await chrome.permissions.contains({ origins: [permission('google_flow')] })) return;
  const installed = new Set((await chrome.scripting.getRegisteredContentScripts()).map(s => s.id));
  const scripts: chrome.scripting.RegisteredContentScript[] = [
    { id: 'quota-flow-relay', matches: ['https://flow.google.com/*'], js: ['flow-relay.js'], runAt: 'document_start', world: 'ISOLATED' },
    { id: 'quota-flow-observer', matches: ['https://flow.google.com/*'], js: ['flow-main.js'], runAt: 'document_start', world: 'MAIN' },
  ];
  const missing = scripts.filter(s => !installed.has(s.id)); if (missing.length) await chrome.scripting.registerContentScripts(missing);
}
async function ready(tabId: number) {
  if ((await chrome.tabs.get(tabId)).status === 'complete') return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('Provider page took too long to load. Open it and complete sign-in, then retry.')); }, 15000);
    const listener = (id: number, info: chrome.tabs.OnUpdatedInfo) => { if (id === tabId && info.status === 'complete') { cleanup(); resolve(); } };
    const removed = (id: number) => { if (id === tabId) { cleanup(); reject(new Error('Provider tab was closed.')); } };
    function cleanup() { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(listener); chrome.tabs.onRemoved.removeListener(removed); }
    chrome.tabs.onUpdated.addListener(listener); chrome.tabs.onRemoved.addListener(removed);
    // Close the race between tabs.get and listener registration.
    void chrome.tabs.get(tabId).then(tab => { if (tab.status === 'complete') { cleanup(); resolve(); } }).catch(() => { cleanup(); reject(new Error('Provider tab is unavailable.')); });
  });
}
async function fetchProvider(id: ProviderId, endpoint: string, workspaces = false): Promise<unknown> {
  if (!await chrome.permissions.contains({ origins: [permission(id)] })) throw new Error('Connect this provider to grant access to its site.');
  if (id === 'elevenlabs') {
    const key = (await chrome.storage.session.get('elevenlabsKey')).elevenlabsKey;
    if (typeof key !== 'string' || !key) throw new Error('Enter your ElevenLabs API key for this browser session.');
    const response = await fetch(adapterById[id].endpoint, { headers: { 'xi-api-key': key }, redirect: 'error', signal: AbortSignal.timeout(16000) });
    if (!response.ok) throw new Error(`${response.status}: ElevenLabs subscription request failed.`);
    if (!response.body) throw new Error('ElevenLabs returned an empty response.');
    const reader = response.body.getReader(); let size = 0; let text = ''; const decoder = new TextDecoder();
    while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.byteLength; if (size > 262144) { await reader.cancel(); throw new Error('Response exceeds 256 KiB.'); } text += decoder.decode(chunk.value, { stream: true }); }
    return JSON.parse(text + decoder.decode());
  }
  const flow = id === 'google_flow' && new URL(endpoint).pathname === '/__quota/flow-credits';
  if (flow) await flowScripts();
  // Temporary tabs use this profile's normal sign-in and are always removed.
  // Existing user tabs are never reloaded or closed.
  const tab = await chrome.tabs.create({ url: adapterById[id].target, active: false });
  if (!tab.id) throw new Error('Could not open a provider tab.');
  const tabId = tab.id;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const job = flow ? new Promise<Reply>(resolve => flowPending.set(tabId, resolve)) : (async () => {
      await ready(tabId);
      const current = await chrome.tabs.get(tabId);
      if (!current.url || new URL(current.url).origin !== new URL(adapterById[id].target).origin) throw new Error('401: Sign in to the provider in Chrome, then retry.');
      const result = await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', func: pageFetch, args: [endpoint, id, workspaces] });
      return result[0]?.result ?? { error: 'Provider page returned no result.' };
    })();
    const result = await Promise.race([job, new Promise<Reply>((_, reject) => { timer = setTimeout(() => reject(new Error('Quota check timed out. Open the provider, complete sign-in or challenges, then retry.')), 20000); })]);
    if (result.error) throw new Error(result.error.replaceAll('desktop app', 'Chrome'));
    return result.data;
  } finally { clearTimeout(timer); flowPending.delete(tabId); await chrome.tabs.remove(tabId).catch(() => {}); }
}
async function sync(id: ProviderId) {
  if (inflight.has(id)) return inflight.get(id);
  const task = (async () => {
    const state = await read(); const config = state.preferences.providers[id];
    if (!config.enabled || config.manualWindows?.length) return;
    try {
      const data = await fetchProvider(id, endpointFor(id, config.endpoint)); const quota = normalized(adapterById[id], data);
      await update(s => { if (s.preferences.providers[id].endpoint === config.endpoint && !s.preferences.providers[id].manualWindows?.length && s.preferences.providers[id].enabled) { s.quotas[id] = quota; delete s.errors[id]; } });
      await notify(id);
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 300) : 'Sync failed.';
      await update(s => { if (!s.preferences.providers[id].enabled || s.preferences.providers[id].manualWindows?.length || s.preferences.providers[id].endpoint !== config.endpoint) return; s.errors[id] = message; s.quotas[id] = { ...displayQuota(s, id), status: /401|403/.test(message) ? 'expired' : 'error' }; });
      throw new Error(message);
    }
  })();
  inflight.set(id, task); try { return await task; } finally { inflight.delete(id); }
}
async function notify(id: ProviderId) {
  const state = await read(); if (!state.notifications || !await chrome.permissions.contains({ permissions: ['notifications'] })) return;
  const q = displayQuota(state, id); const now = Date.now();
  const low = q.windows.find(w => w.total > 0 && w.remaining / w.total <= .15);
  const due = q.windows.find(w => w.resetsAt && Date.parse(w.resetsAt) <= now);
  const expiry = q.resetBank && Date.parse(q.resetBank.expiresAt) - now < 48 * 3600000 && Date.parse(q.resetBank.expiresAt) > now ? q.resetBank : undefined;
  const key = low ? `low:${low.id}:${low.resetsAt ?? 'undated'}` : due ? `reset:${due.id}:${due.resetsAt}` : expiry ? `bank:${expiry.expiresAt}` : '';
  if (!key) return;
  const storedKey = `alert:${id}`;
  if ((await chrome.storage.local.get(storedKey))[storedKey] === key) return;
  await chrome.storage.local.set({ [storedKey]: key });
  try { await chrome.notifications.create(`quota-${id}`, { type: 'basic', iconUrl: 'icon.png', title: `${q.name} · Quota`, message: low ? `${low.label}: ${Math.round(low.remaining / low.total * 100)}% left.` : due ? `${due.label}: reset time reached. Check the provider for availability.` : `${expiry!.count} reset bank expires soon.` }); }
  catch { await chrome.storage.local.remove(storedKey); }
}
async function syncAll() { const state = await read(); for (const a of adapters) if (state.preferences.providers[a.id].enabled) { await sync(a.id).catch(() => {}); await notify(a.id).catch(() => {}); } }
async function initialize() {
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  await chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  if (!await chrome.alarms.get('quota-sync')) await chrome.alarms.create('quota-sync', { periodInMinutes: 15 });
  if (!await chrome.alarms.get('quota-desktop')) await chrome.alarms.create('quota-desktop', { periodInMinutes: .5 });
  void pumpDesktop(fetchProvider);
  await flowScripts();
}
chrome.runtime.onInstalled.addListener(() => { void initialize(); });
chrome.runtime.onStartup.addListener(() => { void initialize(); });
chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === 'quota-sync') void syncAll(); if (alarm.name === 'quota-desktop') void pumpDesktop(fetchProvider); });
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === 'desktop_pair_page') {
    if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || sender.url !== 'http://127.0.0.1:47831/connect' || typeof message.hash !== 'string' || !/^#[a-f0-9]{32}\/(claude|chatgpt|cursor|magnific|midjourney|google_flow)$/.test(message.hash)) return false;
    void chrome.tabs.create({ url: chrome.runtime.getURL('pair.html') + message.hash, active: true }).then(() => respond({ ok: true })); return true;
  }
  if (message?.type === 'flow_result') {
    if (sender.id === chrome.runtime.id && sender.frameId === 0 && sender.tab?.id && sender.url?.startsWith('https://flow.google.com/')) {
      const waiting = flowPending.get(sender.tab.id);
      if (waiting) {
        if (Number.isSafeInteger(message.data?.remainingCredits) && message.data.remainingCredits >= 0) waiting({ data: { remainingCredits: message.data.remainingCredits } });
        else if (typeof message.error === 'string') waiting({ error: message.error.slice(0, 300) });
      }
    }
    return false;
  }
  // Provider pages/content scripts cannot invoke privileged extension commands.
  if (sender.id !== chrome.runtime.id || sender.tab && !sender.url?.startsWith(chrome.runtime.getURL('')) || !sender.url?.startsWith(chrome.runtime.getURL(''))) return false;
  void (async () => {
    switch (message?.type) {
      case 'desktop_wake': await initialize(); return;
      case 'state': return read();
      case 'save': { const id = provider(message.id); const config = validateConfig(id, message.config); await update(s => { s.preferences.providers[id] = config; delete s.errors[id]; }); return read(); }
      case 'connect': { const id = provider(message.id); if (!await chrome.permissions.contains({ origins: [permission(id)] })) throw new Error('Grant provider access first.'); if (id === 'google_flow') await flowScripts(); await chrome.tabs.create({ url: id === 'elevenlabs' ? 'https://elevenlabs.io/app/subscription' : adapterById[id].target, active: true }); return; }
      case 'sync': if (message.id) await sync(provider(message.id)); else await syncAll(); return read();
      case 'workspaces': return fetchProvider('claude', endpointFor('claude', adapterById.claude.endpoint), true);
      case 'key': if (typeof message.key !== 'string' || !message.key.trim() || message.key.length > 1024 || /[\r\n]/.test(message.key)) throw new Error('Enter a valid API key.'); await chrome.storage.session.set({ elevenlabsKey: message.key.trim() }); return;
      case 'remove_key': await chrome.storage.session.remove('elevenlabsKey'); return;
      case 'notifications': if (message.enabled && !await chrome.permissions.contains({ permissions: ['notifications'] })) throw new Error('Allow notifications first.'); await update(s => { s.notifications = !!message.enabled; }); return read();
      case 'disconnect': { const id = provider(message.id); await update(s => { s.preferences.providers[id].enabled = false; delete s.quotas[id]; delete s.errors[id]; }); if (id === 'elevenlabs') await chrome.storage.session.remove('elevenlabsKey'); if (id === 'google_flow') await chrome.scripting.unregisterContentScripts({ ids: ['quota-flow-relay', 'quota-flow-observer'] }).catch(() => {}); await chrome.permissions.remove({ origins: [permission(id)] }); return read(); }
      default: throw new Error('Unsupported extension request.');
    }
  })().then(data => respond({ ok: true, data })).catch(error => respond({ ok: false, error: error instanceof Error ? error.message : 'Request failed.' }));
  return true;
});
