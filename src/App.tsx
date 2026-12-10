import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { adapters } from './adapters';
import { ProviderCard } from './components/ProviderCard';
import { Icon } from './components/Icons';
import { previewQuotas } from './fixtures/preview';
import { native, openSettings } from './native';
import { effective, useQuota } from './state';
import { branding } from './branding';
const widgetOnly = native || new URLSearchParams(location.search).has('widget');

export default function App() {
  const { snapshot, ready, error, setError, busy, sync, save } = useQuota(true);
  const [now, setNow] = useState(Date.now());
  const [page, setPage] = useState(0);
  const widget = useRef<HTMLElement>(null);
  const [preview, setPreview] = useState(!native);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  const all = preview ? previewQuotas(now) : adapters.map(a => effective(snapshot, a.id)).filter(q => q.enabled);
  const pages = Math.max(1, Math.ceil(all.length / 4));
  const activePage = Math.min(page, pages - 1);
  const visible = all.slice(activePage * 4, activePage * 4 + 4);
  useLayoutEffect(() => {
    if (!widgetOnly || !widget.current) return;
    const element = widget.current;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Measure untransformed content so resizing cannot create a feedback loop.
        const scale = Math.min(1, innerHeight / element.offsetHeight, innerWidth / element.offsetWidth);
        element.style.transform = `scale(${scale})`;
      });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(element); window.addEventListener('resize', fit); fit();
    return () => { observer.disconnect(); window.removeEventListener('resize', fit); cancelAnimationFrame(frame); };
  }, []);
  const act = (action: Promise<unknown>) => { void action.catch(e => setError(String(e))); };
  const configured = adapters.filter(a => effective(snapshot, a.id).windows.length > 0).length;
  return <div className={`app-scene ${widgetOnly ? 'native-scene' : ''}`}>
    {!widgetOnly && <header className="preview-page-header"><div className="preview-identity"><span className="app-mark" aria-hidden="true">q<span>·</span></span><span>quota <small>FOR DESKTOP</small></span></div><span className="platform-label"><Icon name="desktop" size={15}/> Windows & macOS</span></header>}
    {!widgetOnly && <div className="preview-intro"><span className="eyebrow">YOUR DESKTOP, A LITTLE CALMER.</span><h1>Your subscriptions, at a glance.</h1><p>Quotas, credits, and next resets. All in one quiet widget.</p></div>}
    <main ref={widget} className={`widget ${widgetOnly ? 'native-widget' : ''}`} aria-label="AI subscription quota widget">
      <header className={`widget-header ${snapshot.preferences.locked ? 'position-locked' : 'position-unlocked'}`} title={snapshot.preferences.locked ? 'Unlock position to move the widget' : 'Drag here to move the widget'} onMouseDown={event => {
        if (!native || snapshot.preferences.locked || event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
        event.preventDefault(); act(getCurrentWindow().startDragging());
      }}>
        <div className="wordmark"><span className="app-mark" aria-hidden="true">q<span>·</span></span>{native ? <h1>quota</h1> : <span className="widget-title">quota</span>}<span className="widget-kind" title={`Created by ${branding.author}`}>{branding.company}</span></div>
        <div className="widget-controls">
          <button aria-label="Sync all providers now" title={native ? 'Sync all' : 'Sync is available in the desktop app'} disabled={busy || !native || preview} onClick={() => act(sync())}><span className={busy ? 'spinning' : ''}><Icon name="sync" size={16}/></span></button>
          <button aria-label={snapshot.preferences.locked ? 'Unlock widget position' : 'Lock widget position'} title={snapshot.preferences.locked ? 'Unlock position' : 'Lock position'} onClick={() => act(save({ ...snapshot.preferences, locked: !snapshot.preferences.locked }))}><Icon name={snapshot.preferences.locked ? 'lock' : 'unlock'} size={16}/></button>
          <button aria-label="Open settings" title="Settings" onClick={() => act(openSettings())}><Icon name="settings" size={16}/></button>
        </div>
      </header>
      {!preview && ready && configured === 0 && <button className="onboarding-strip" onClick={() => act(openSettings('wizard'))}><span><strong>Your subscriptions, together.</strong><small>Sign in once. Keep your headroom in view.</small></span><span className="onboarding-arrow"><Icon name="arrow" size={17}/></span></button>}
      {!ready ? <p className="loading">Loading your workspace…</p> : <div className="provider-grid">{visible.map(q => <ProviderCard key={q.id} quota={q} now={now} reconnect={() => act(openSettings(q.status === 'connected' ? q.id : `wizard_${q.id}`))}/>)}</div>}
      {ready && !all.length && <div className="empty-state"><Icon name="desktop" size={32}/><h2>Make room for your next idea.</h2><p>Add a subscription to see your quotas here.</p><button className="primary" onClick={() => act(openSettings('wizard'))}>Connect a provider<Icon name="plus" size={16}/></button></div>}
      {error && <div role="status" className="inline-error"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><Icon name="close" size={14}/></button></div>}
      <footer className="widget-footer"><span><span className={`connection-indicator ${native && !preview ? 'live' : ''}`}/>{busy ? 'Refreshing quotas…' : preview ? 'Sample data · preview only' : native ? 'Live quotas' : 'Your local preview workspace'}</span><div>{pages > 1 && <button aria-label={`Next provider page, page ${activePage + 1} of ${pages}`} onClick={() => setPage((activePage + 1) % pages)}>{activePage + 1} / {pages}<Icon name="arrow" size={12}/></button>}<button className="add-provider" onClick={() => act(openSettings('wizard'))}><Icon name="plus" size={13}/>Connect provider</button></div></footer>
    </main>
    {!widgetOnly && <footer className="preview-page-footer"><p><Icon name="desktop" size={16}/><strong>A desktop app, through and through.</strong><span>This is the design preview. The installed app opens your default browser for subscription sign-in.</span></p><div><button className="secondary" onClick={() => act(openSettings('wizard'))}>Explore connection setup<Icon name="arrow" size={14}/></button><button className="preview-toggle" aria-pressed={preview} onClick={() => setPreview(!preview)}>{preview ? 'Show my workspace' : 'Show sample widget'}</button></div></footer>}
    {native && <button className="resize-grip" aria-label="Resize widget from bottom right" title="Drag to resize" onMouseDown={event => { if (event.button === 0) { event.preventDefault(); act(getCurrentWindow().startResizeDragging('SouthEast')); } }}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14"><path d="M3 11 11 3M7 11l4-4" stroke="currentColor" strokeWidth="1.5"/></svg></button>}
  </div>;
}
