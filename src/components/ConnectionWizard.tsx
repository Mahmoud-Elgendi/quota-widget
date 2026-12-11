import { useEffect, useRef, useState } from 'react';
import { adapters, adapterById, withCurrentDefaults } from '../adapters';
import { normalized } from '../adapters/shared';
import { command, native } from '../native';
import type { ProviderId, ProviderQuota, QuotaWindow, Snapshot } from '../types/quota';
import { connectionConfig, manualWindow } from '../utils/connection';
import { BrandIcon } from './BrandIcons';
import { Icon } from './Icons';
import { DesktopSetupAction } from './DesktopSetupAction';
import { ClaudeWorkspacePicker } from './ClaudeWorkspacePicker';
import { beginProviderLogin, type LoginMethod, type BrowserConnection } from '../utils/providerLogin';

type Step = 0 | 1 | 2 | 3;
export function ConnectionWizard({ initialProvider, onFinish }: { initialProvider?: ProviderId; onFinish: (id: ProviderId) => void }) {
  const [step, setStep] = useState<Step>(initialProvider ? 1 : 0);
  const [id, setId] = useState<ProviderId>(initialProvider ?? 'claude');
  const [opened, setOpened] = useState(false);
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('browser');
  const [browser, setBrowser] = useState<BrowserConnection>();
  const [key, setKey] = useState('');
  const [endpoint, setEndpoint] = useState(adapterById[id].endpoint);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false);
  const [label, setLabel] = useState('Monthly');
  const [remaining, setRemaining] = useState('');
  const [total, setTotal] = useState('100');
  const [unit, setUnit] = useState<QuotaWindow['unit']>('percent');
  const [verified, setVerified] = useState<ProviderQuota>();
  const [savedManual, setSavedManual] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const adapter = adapterById[id];
  const browserReady = !!browser?.paired && !!browser.providers?.includes(id);
  useEffect(() => {
    if (!native || step !== 1 || id === 'elevenlabs') return;
    let alive = true;
    const refresh = () => { void command<BrowserConnection>('browser_connection').then(s => { if (alive) setBrowser(s); }).catch(() => {}); };
    refresh(); const timer = setInterval(refresh, 1500);
    return () => { alive = false; clearInterval(timer); };
  }, [id, step]);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }, [step]);
  useEffect(() => { let active = true; void command<Snapshot>('load_state').then(s => { if (active) setEndpoint(withCurrentDefaults(s.preferences).providers[id].endpoint); }).catch(e => { if (active) setError(String(e)); }); return () => { active = false; }; }, [id]);
  async function run(action: () => Promise<void>) {
    setPending(true); setError(''); setMessage('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setPending(false); }
  }
  function choose(provider: ProviderId) { setId(provider); setOpened(false); setLoginMethod('browser'); setKey(''); setVerified(undefined); setManual(false); setError(''); setMessage(''); }
  async function openLogin(method: LoginMethod = 'browser') {
    await beginProviderLogin(id, adapter.target, method); setOpened(true); setLoginMethod(method);
    setMessage(method === 'browser' ? 'Sign in using the browser profile you paired with Quota, then return. Verification checks usage in that browser.' : 'Sign in in the Quota provider window, then return here. This creates or renews the session used for automatic sync.');
  }
  async function completeLogin() {
    if (id === 'elevenlabs') {
      if (!key.trim()) throw new Error('Enter your ElevenLabs API key to continue.');
      await command('set_api_key', { key: key.trim() }); setKey('');
    } else {
      if (!opened) throw new Error('Choose browser or in-app sign-in before continuing.');
      await command('finish_provider_login', { id });
    }
    setStep(2);
  }
  async function verify() {
    if (!endpoint.trim()) throw new Error('Automatic quota access needs an endpoint for this provider. Choose manual tracking, or configure the endpoint below.');
    const state = await command<Snapshot>('load_state');
    const data = await command<unknown>('sync_provider', { id, target: adapter.target, endpoint: endpoint.trim() });
    const q = normalized(adapter, data, state.preferences.providers?.[id]?.mappings);
    setVerified(q); setMessage('Quota verified. Add this provider to start automatic tracking.');
  }
  async function finish() {
    if (!manual && !verified) throw new Error('Verify quota access before adding this provider, or choose manual tracking.');
    const window = manual ? manualWindow(label, remaining, total, unit) : undefined;
    // Load at save time so changes from other windows are preserved.
    const state = await command<Snapshot>('load_state');
    state.preferences = withCurrentDefaults(state.preferences);
    const config = state.preferences.providers[id];
    if (!manual && verified) await command('save_quota', { quota: verified });
    await command('save_preferences', { preferences: { ...state.preferences, providers: { ...state.preferences.providers, [id]: connectionConfig(config, endpoint, window) } } });
    setSavedManual(manual); setStep(3);
  }
  const titles = ['Bring your subscriptions together.', `Connect your ${adapter.name} account.`, 'A quick check. Then you’re set.', 'A little more headroom.'];
  return <section className="connection-wizard" aria-label="Connect a provider">
    <div className="wizard-topline"><span className="desktop-badge"><Icon name="desktop" size={14}/>{native ? 'QUOTA DESKTOP' : 'DESKTOP APP PREVIEW'}</span><span>STEP {step + 1} OF 4</span></div>
    <ol className="wizard-steps" aria-label="Setup progress">{['Choose', manual && step >= 2 ? 'Manual' : 'Sign in', 'Verify', 'Ready'].map((name, i) => <li key={i} className={step === i ? 'current' : step > i ? 'complete' : ''} aria-current={step === i ? 'step' : undefined}><span>{step > i ? <Icon name="check" size={12}/> : i + 1}</span>{name}</li>)}</ol>
    <div className="wizard-heading"><h1 ref={heading} tabIndex={-1}>{titles[step]}</h1><p>{step === 0 ? 'Choose a provider you already subscribe to. Connect as many as you like, one at a time.' : step === 1 ? 'Use the account that holds your subscription. No new subscription or purchase needed.' : step === 2 ? 'We only show usage we can verify, or numbers you enter yourself.' : `${adapter.name} is now on your widget. You can adjust the details any time.`}</p></div>
    {!native && step < 3 && <div className="wizard-preview"><Icon name="desktop"/><div><strong>You’re viewing the design preview.</strong><p>The installed desktop app opens your default browser for sign-in. This page is only a design preview; manual tracking is available here.</p></div></div>}
    {step === 0 && <div className="provider-picker">{adapters.map(a => <button key={a.id} className={`provider-choice ${id === a.id ? 'selected' : ''}`} aria-pressed={id === a.id} onClick={() => choose(a.id)}><BrandIcon id={a.id}/><span><strong>{a.name}</strong><small>{a.id === 'elevenlabs' ? 'Connect with an API key' : 'Sign in to your subscription'}</small></span><span className="choice-radio">{id === a.id && <Icon name="check" size={12}/>}</span></button>)}</div>}
    {step === 1 && <>
      <div className="login-panel"><BrandIcon id={id}/><h3>{id === 'elevenlabs' ? 'A secure key for your subscription' : `Your existing ${adapter.name} subscription`}</h3><p>{id === 'elevenlabs' ? 'ElevenLabs shares quota through its official API. Your key is stored in your operating system’s credential vault.' : 'Sign in using your default browser, such as Edge or Chrome, then return to Quota.'}</p>
        {!native ? <DesktopSetupAction/> : id === 'elevenlabs' ? <><button className="secondary" disabled={pending} onClick={() => void run(() => openLogin('browser'))}>Open ElevenLabs account<Icon name="external" size={15}/></button><label className="field">ElevenLabs API key<input type="password" autoComplete="off" value={key} disabled={pending} onChange={e => setKey(e.target.value)} placeholder="Paste your API key"/></label></>  : <><button className="secondary" disabled={pending || !browser?.ready} onClick={() => void run(async () => { await command('pair_browser', { id }); setMessage('In your browser, connect the Quota companion and allow this provider. Then return here to continue sign-in.'); })}>{browserReady ? 'Reconnect browser companion' : 'Connect Edge / Chrome companion'}<Icon name="external" size={15}/></button><p role="status">{browser?.error ?? (browserReady ? browser?.online ? 'Browser companion connected.' : 'Paired browser is offline. Open it or reconnect.' : 'Browser sign-in requires the Quota companion in that browser profile.')}</p><button className="primary" disabled={pending || !browserReady || !browser?.online} onClick={() => void run(() => openLogin('browser'))}>{opened && loginMethod === 'browser' ? 'Reopen in paired browser' : `Sign in to ${adapter.name}`}<Icon name="external" size={16}/></button></>}
        {native && id !== 'elevenlabs' && <div className="browser-signin-details"><p>Browser cookies stay in your browser. The companion sends usage data to this desktop app. To connect without a companion, choose in-app sign-in.</p><button className="secondary" disabled={pending} onClick={() => void run(() => openLogin('app'))}>Use in-app sign-in for quota sync<Icon name="desktop" size={15}/></button></div>}
        <span className="privacy-line"><Icon name="lock" size={13}/> {id === 'elevenlabs' ? 'Stored in the OS vault, never in preferences' : 'Your password stays on the provider’s own page'}</span>
      </div>
      <button className="manual-alternative" disabled={pending} onClick={() => { setManual(true); setStep(2); }}>Prefer to enter quotas yourself? Use manual tracking <Icon name="arrow" size={13}/></button>
    </>}
    {step === 2 && <>
      <div className="tracking-options" role="group" aria-label="Tracking mode"><button disabled={pending} aria-pressed={!manual} onClick={() => { setManual(false); setError(''); }}><Icon name="sync" size={15}/>Automatic sync</button><button disabled={pending} aria-pressed={manual} onClick={() => { setManual(true); setError(''); }}><Icon name="edit" size={15}/>Manual tracking</button></div>
      {manual ? <div className="manual-setup"><p className="wizard-helper">Enter the quota shown in your subscription dashboard. You can add a second window and reset dates in provider settings.</p><div className="field-grid"><label className="field">Quota window<input disabled={pending} value={label} onChange={e => setLabel(e.target.value)}/></label><label className="field">Unit<select disabled={pending} value={unit} onChange={e => { const value = e.target.value as QuotaWindow['unit']; setUnit(value); setTotal(value === 'percent' ? '100' : ''); }}><option value="percent">Percent</option><option value="credits">Credits</option><option value="count">Count</option></select></label><label className="field">Remaining<input type="number" min={0} disabled={pending} placeholder="e.g. 71" value={remaining} onChange={e => setRemaining(e.target.value)}/></label><label className="field">Total quota<input type="number" min={1} disabled={pending} readOnly={unit === 'percent'} value={total} placeholder="e.g. 200000" onChange={e => setTotal(e.target.value)}/></label></div></div> : <div className="verify-panel"><BrandIcon id={id}/><h3>{verified ? 'Your quota is ready.' : 'Let’s check your quota.'}</h3><p>{verified ? `${verified.windows.length} quota ${verified.windows.length === 1 ? 'window' : 'windows'} received from ${adapter.name}.` : endpoint ? 'Check that your subscription usage is available before adding it to the widget.' : 'Your login session and quota access are separate. This provider needs an endpoint configured for automatic tracking. Manual tracking is available now.'}</p>{id === 'chatgpt' && <p className="quota-source-note">This checks the Codex allowance included with your ChatGPT subscription. Chat messages, images, and research have separate limits.</p>}<button className="primary" disabled={!native || pending} onClick={() => void run(verify)}><Icon name={verified ? 'check' : 'sync'} size={16}/>{pending ? 'Checking…' : verified ? 'Check again' : 'Verify quota access'}</button>{id === 'claude' && <ClaudeWorkspacePicker endpoint={endpoint} disabled={pending} onChange={value => { setEndpoint(value); setVerified(undefined); }}/>} {id !== 'elevenlabs' && <details className="wizard-advanced"><summary>Advanced: quota endpoint</summary><label className="field">Authenticated JSON endpoint<input disabled={pending} value={endpoint} placeholder="/api/usage" onChange={e => { setEndpoint(e.target.value); setVerified(undefined); }}/></label><p>{adapter.note} Existing custom field mappings are used when verifying.</p></details>}</div>}
    </>}
    {step === 3 && <div className="wizard-success"><span className="success-check"><Icon name="check" size={28}/></span><div className="success-provider"><BrandIcon id={id}/><strong>{adapter.name}</strong><span>{savedManual ? 'Manual tracking' : 'Quota verified'}</span></div><p>{savedManual ? 'Your values are saved locally and clearly marked as manual. Update them whenever you need.' : 'Your quota will refresh on your sync schedule. Countdown timers update locally.'}</p><div className="success-details"><span><Icon name="desktop" size={15}/> Windows & macOS desktop app</span><span><Icon name="lock" size={15}/> Sync sessions stay on this device</span></div></div>}
    {error && <p className="inline-error" role="alert">{error}</p>}{message && <p className="feedback" role="status"><Icon name="check" size={16}/>{message}</p>}
    <footer className="wizard-actions">{step > 0 && step < 3 ? <button className="wizard-back" disabled={pending} onClick={() => { setStep((step - 1) as Step); setError(''); setMessage(''); }}><Icon name="back" size={14}/>Back</button> : <span className="wizard-helper">{step === 0 ? 'Your subscriptions. One quiet place.' : 'Ready whenever you are.'}</span>}<div>{step === 0 && <button className="primary" onClick={() => { setStep(1); setError(''); }}>Continue with {adapter.name}<Icon name="arrow" size={14}/></button>}{step === 1 && <button className="primary" disabled={!native || pending || (id === 'elevenlabs' ? !key.trim() : !opened)} onClick={() => void run(completeLogin)}>{pending ? 'Saving…' : id === 'elevenlabs' ? 'Save key & continue' : 'I’ve signed in'}<Icon name="arrow" size={14}/></button>}{step === 2 && <button className="primary" disabled={pending || (!manual && !verified)} onClick={() => void run(finish)}>{pending ? 'Adding…' : 'Add to my widget'}<Icon name="check" size={15}/></button>}{step === 3 && <><button className="secondary" onClick={() => { choose('claude'); setStep(0); setMessage(''); }}>Connect another</button><button className="primary" onClick={() => onFinish(id)}>Done<Icon name="check" size={15}/></button></>}</div></footer>
  </section>;
}
