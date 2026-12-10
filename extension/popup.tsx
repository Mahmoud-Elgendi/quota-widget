import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { adapters, adapterById } from '../src/adapters';
import { ProviderCard } from '../src/components/ProviderCard';
import { BrandIcon } from '../src/components/BrandIcons';
import { BrandCredits } from '../src/components/BrandCredits';
import { branding } from '../src/branding';
import { Icon } from '../src/components/Icons';
import type { ProviderConfig, ProviderId, QuotaWindow } from '../src/types/quota';
import type { ClaudeWorkspace } from '../src/adapters/claude';
import { claudeUsageEndpoint } from '../src/adapters/claude';
import { previewQuotas } from '../src/fixtures/preview';
import { displayQuota, freshState, permission, type ExtensionState } from './model';
import '../src/styles.css';
import '../src/widget.css';
import './popup.css';

const extension = typeof chrome !== 'undefined' && !!chrome.runtime?.id;
const standalone = new URLSearchParams(location.search).has('setup');
document.documentElement.classList.add('extension-page');
document.documentElement.classList.toggle('setup-tab', standalone);
async function request<T = void>(type: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!extension) throw new Error('Design preview only. Load the extension in Chrome to connect providers.');
  const reply = await chrome.runtime.sendMessage({ type, ...args });
  if (!reply?.ok) throw new Error(reply?.error ?? 'The extension worker did not respond. Try reopening Quota.');
  return reply.data as T;
}
function preview() {
  const state = freshState(); for (const q of previewQuotas(Date.now())) { state.quotas[q.id] = q; Object.assign(state.preferences.providers[q.id], { enabled: true, renewsAt: q.renewsAt, resetBank: q.resetBank }); } return state;
}
function App() {
  const [state, setState] = useState<ExtensionState>(extension ? freshState : preview);
  const [ready, setReady] = useState(!extension);
  const [selected, select] = useState<ProviderId>(); const [page, setPage] = useState(0);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [now, setNow] = useState(Date.now());
  async function load() { setState(await request<ExtensionState>('state')); setReady(true); }
  useEffect(() => {
    if (!extension) return;
    void load().catch(e => setError(String(e)));
    const listener = () => { void load().catch(() => {}); }; chrome.storage.onChanged.addListener(listener);
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => { chrome.storage.onChanged.removeListener(listener); clearInterval(timer); };
  }, []);
  async function run(action: () => Promise<unknown>) { setBusy(true); setError(''); try { await action(); if (extension) await load(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } }
  const ordered = extension ? adapters.map(a => a.id) : previewQuotas(now).map(q => q.id);
  const enabled = ordered.map(id => displayQuota(state, id)).filter(q => q.enabled);
  const pages = Math.max(1, Math.ceil(enabled.length / 4)); const activePage = Math.min(page, pages - 1);
  return <main className="extension-shell">
    <header className="extension-header"><button className="extension-home" onClick={() => select(undefined)} aria-label="Quota home"><span className="app-mark">q<span>·</span></span><strong>quota</strong></button><span className="extension-publisher" title={`Created by ${branding.author}`}>{branding.company}</span><div className="extension-actions"><button title="Refresh quotas" aria-label="Refresh quotas" disabled={busy || !extension} onClick={() => void run(() => request('sync'))}><Icon name="sync" size={16}/></button><button title="Open setup in a tab" aria-label="Open setup in a tab" disabled={!extension} onClick={() => void chrome.runtime.openOptionsPage()}><Icon name="external" size={16}/></button></div></header>
    {!extension && <p className="extension-notice">Sample data · design preview. Provider connections work in the installed extension.</p>}
    {error && <div className="inline-error" role="status"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><Icon name="close" size={14}/></button></div>}
    {selected ? <Setup key={selected} id={selected} config={state.preferences.providers[selected]} quota={state.quotas[selected]} error={state.errors[selected]} busy={busy} run={run} back={() => select(undefined)}/> : <>
      {!ready ? <p className="loading">Loading your quotas…</p> : enabled.length ? !choosing && <div className="provider-grid extension-grid">{enabled.slice(activePage * 4, activePage * 4 + 4).map(q => <ProviderCard key={q.id} quota={q} now={now} reconnect={() => select(q.id)}/>)}</div> : <section className="extension-welcome"><span className="eyebrow">YOUR CHROME WORKSPACE</span><h1>Your subscriptions, together.</h1><p>Connect a provider, sign in with your existing subscription, and verify your quota.</p><p>Your Chrome sessions are separate from the desktop app.</p></section>}
      <footer className="widget-footer"><span><span className="connection-indicator live"/>{busy ? 'Checking quotas…' : 'Refreshes every 15 min'}</span><div>{pages > 1 && !choosing && <button aria-label={`Next provider page, ${activePage + 1} of ${pages}`} onClick={() => setPage((activePage + 1) % pages)}>{activePage + 1} / {pages}<Icon name="arrow" size={12}/></button>}{enabled.length > 0 && <button onClick={() => setChoosing(!choosing)}>{choosing ? 'Back to quotas' : 'Connect & manage'}<Icon name={choosing ? 'back' : 'plus'} size={12}/></button>}</div></footer>
      {(!enabled.length || choosing) && <section className="extension-provider-list" aria-label="Connect or manage providers"><h2>Choose a provider</h2><div>{adapters.map(a => <button key={a.id} onClick={() => { select(a.id); setChoosing(false); }}><BrandIcon id={a.id}/><span>{a.name}</span>{state.preferences.providers[a.id].enabled ? <Icon name="check" size={13}/> : <Icon name="plus" size={13}/>}</button>)}</div></section>}
      <label className="extension-alerts"><input type="checkbox" disabled={busy || !extension} checked={state.notifications} onChange={event => { const enabled = event.target.checked; const grant = enabled ? chrome.permissions.request({ permissions: ['notifications'] }) : Promise.resolve(true); void run(async () => { if (!await grant) throw new Error('Notifications were not allowed.'); await request('notifications', { enabled }); }); }}/>Notify me about low quotas, reset times, and expiring reset banks</label>
    </>}
    <p className="extension-footnote">Stored locally in this Chrome profile. No analytics or hosted account service.</p>
    <BrandCredits compact/>
  </main>;
}
type Run = (action: () => Promise<unknown>) => Promise<void>;
function Setup({ id, config, quota, error, busy, run, back }: { id: ProviderId; config: ProviderConfig; quota?: { lastSyncedAt?: string }; error?: string; busy: boolean; run: Run; back: () => void }) {
  const adapter = adapterById[id];
  const [manual, setManual] = useState(!!config.manualWindows?.length);
  const [endpoint, setEndpoint] = useState(config.endpoint);
  const [windows, setWindows] = useState<QuotaWindow[]>(config.manualWindows?.length ? config.manualWindows : [{ id: 'manual-0', label: 'Monthly', remaining: 0, total: 100, unit: 'percent' }]);
  const [renewal, setRenewal] = useState(config.renewsAt?.slice(0, 10) ?? '');
  const [bank, setBank] = useState(config.resetBank?.count.toString() ?? ''); const [expiry, setExpiry] = useState(config.resetBank?.expiresAt.slice(0, 10) ?? '');
  const [key, setKey] = useState(''); const [workspaces, setWorkspaces] = useState<ClaudeWorkspace[]>([]);
  const [verified, setVerified] = useState(false); const [step, setStep] = useState<1 | 2 | 3>(1);
  const asDate = (v: string) => v ? `${v}T12:00:00.000Z` : undefined;
  const current = (): ProviderConfig => ({ enabled: true, endpoint, manualWindows: manual ? windows : undefined, renewsAt: asDate(renewal), resetBank: bank !== '' ? { count: Number(bank), expiresAt: asDate(expiry) ?? '' } : undefined });
  const save = () => request('save', { id, config: current() });
  function grant() { return chrome.permissions.request({ origins: [permission(id)] }); }
  function connect() {
    const allowed = grant();
    void run(async () => { if (!await allowed) throw new Error('Provider site access was not allowed.'); await save(); await request('connect', { id }); setStep(2); });
  }
  function verify() {
    const allowed = grant();
    void run(async () => { if (!await allowed) throw new Error('Provider site access was not allowed.'); await save(); if (id === 'elevenlabs' && key) { await request('key', { key }); setKey(''); } await request('sync', { id }); setVerified(true); setStep(3); });
  }
  function editWindow(index: number, patch: Partial<QuotaWindow>) { setWindows(previous => previous.map((w, i) => i === index ? { ...w, ...patch } : w)); setVerified(false); }
  return <section className="extension-setup">
    <button className="extension-back" onClick={back}><Icon name="back" size={14}/>All providers</button>
    <div className="extension-setup-title"><BrandIcon id={id}/><h1>Connect {adapter.name}</h1></div>
    <ol className="extension-steps" aria-label="Connection progress">{['Sign in', 'Check quota', 'Ready'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
    <div className="extension-mode"><button aria-pressed={!manual} onClick={() => { setManual(false); setVerified(false); }}>Automatic</button><button aria-pressed={manual} onClick={() => { setManual(true); setVerified(false); }}>Manual tracking</button></div>
    <fieldset disabled={busy || !extension}>
      {!manual ? <>
        <p className="extension-description">Sign in to your existing subscription in this Chrome profile. Return here to verify quota access. Opening the site alone does not connect your quota.</p>
        {id === 'elevenlabs' ? <><label className="field">API key<input type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder="Enter key for this browser session"/></label><p className="extension-description">Kept in session storage until Chrome exits. Never saved to disk by Quota.</p><button className="text-button" onClick={() => void run(() => request('remove_key'))}>Forget session API key</button></> : null}
        {id === 'chatgpt' && <p className="extension-notice">Reads your subscription’s Codex allowance. Chat, image, and research limits are separate.</p>}
        {id === 'google_flow' && <p className="extension-notice">Reads Flow’s AI credit balance. No daily image quota or plan total is inferred, and no credits are spent.</p>}
        {!endpoint && <p className="extension-notice">This provider currently needs a read-only JSON endpoint configured below. Manual tracking works without site access.</p>}
        <div className="extension-buttons"><button className="secondary" onClick={connect}>Sign in to subscription<Icon name="external" size={14}/></button><button className="primary" onClick={verify} disabled={busy || !endpoint}>{busy ? 'Checking…' : verified ? 'Check again' : 'Verify quota access'}</button></div>
        {id === 'claude' && <div><button className="text-button" onClick={() => { const allowed = grant(); void run(async () => { if (!await allowed) throw new Error('Allow Claude site access first.'); setWorkspaces(await request<ClaudeWorkspace[]>('workspaces')); }); }}>Find workspaces</button>{workspaces.length > 0 && <label className="field">Claude workspace<select value={endpoint} onChange={e => { setEndpoint(e.target.value); setVerified(false); }}><option value={adapter.endpoint}>Choose workspace</option>{workspaces.map(w => <option key={w.id} value={claudeUsageEndpoint(w.id)}>{w.name}</option>)}</select></label>}</div>}
        <details className="extension-advanced"><summary>Advanced: quota endpoint</summary><label className="field">Same-origin JSON endpoint<input value={endpoint} readOnly={id === 'elevenlabs'} onChange={e => { setEndpoint(e.target.value); setVerified(false); }}/></label><p className="extension-description">{id === 'elevenlabs' ? 'Uses the official ElevenLabs subscription API.' : id === 'google_flow' ? 'The built-in /__quota/flow-credits marker selects the page balance observer. No endpoint entry is needed.' : adapter.note.replaceAll('app sync session', 'Chrome session').replaceAll('desktop app', 'Chrome')}</p></details>
      </> : <>
        <p className="extension-description">Enter the quota from your subscription dashboard. Manual values stay unchanged until you edit them.</p>
        {windows.map((w, i) => <fieldset className="window-editor" key={w.id}><legend>Quota window {i + 1}</legend><div className="field-grid"><label className="field">Label<input value={w.label} onChange={e => editWindow(i, { label: e.target.value })}/></label><label className="field">Unit<select value={w.unit} onChange={e => editWindow(i, { unit: e.target.value as QuotaWindow['unit'], ...(e.target.value === 'percent' ? { total: 100 } : {}) })}><option value="percent">Percent</option><option value="credits">Credits</option><option value="count">Count</option></select></label><label className="field">Remaining<input type="number" min="0" value={w.remaining} onChange={e => editWindow(i, { remaining: e.target.valueAsNumber })}/></label><label className="field">Total<input type="number" min="1" readOnly={w.unit === 'percent'} value={w.total} onChange={e => editWindow(i, { total: e.target.valueAsNumber })}/></label></div><label className="field">Reset time (optional)<input type="datetime-local" value={w.resetsAt ? new Date(Date.parse(w.resetsAt) - new Date(w.resetsAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''} onChange={e => editWindow(i, { resetsAt: e.target.value ? new Date(e.target.value).toISOString() : undefined })}/></label>{i > 0 && <button className="text-button" onClick={() => setWindows(windows.slice(0, 1))}>Remove second window</button>}</fieldset>)}
        {windows.length < 2 && <button className="secondary" onClick={() => setWindows([...windows, { id: 'manual-1', label: 'Weekly', unit: 'percent', remaining: 0, total: 100 }])}>Add second window</button>}
      </>}
      <details className="extension-advanced"><summary>Renewal date & reset bank</summary><label className="field">Renewal date<input type="date" value={renewal} onChange={e => setRenewal(e.target.value)}/></label><div className="field-grid"><label className="field">Reset bank count<input type="number" min="0" step="1" value={bank} onChange={e => setBank(e.target.value)}/></label><label className="field">Bank expiry<input type="date" value={expiry} onChange={e => setExpiry(e.target.value)}/></label></div></details>
      {error && <p className="extension-notice" role="status">{error} Your previous quota is kept.</p>}
      {verified && <p className="feedback"><Icon name="check" size={16}/>Quota verified. Your provider is ready.</p>}
      {quota?.lastSyncedAt && !verified && <p className="extension-description">Last successful sync: {new Date(quota.lastSyncedAt).toLocaleString()}</p>}
      <div className="extension-buttons"><button className="primary" onClick={() => void run(async () => { await save(); if (manual || verified) { setStep(3); back(); } })}>{manual ? 'Save manual tracking' : 'Save settings'}</button><button className="text-button" onClick={() => void run(async () => { await request('disconnect', { id }); back(); })}>Disconnect & remove access</button></div>
    </fieldset>
  </section>;
}
createRoot(document.getElementById('root')!).render(<App/>);
