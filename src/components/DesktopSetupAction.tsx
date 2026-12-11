import { useId, useState } from 'react';
import { Icon } from './Icons';

export function DesktopSetupAction() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const panel = useId();
  async function copy() {
    try { await navigator.clipboard.writeText('npm run desktop'); setCopied(true); setCopyError(''); }
    catch { setCopyError('Select and copy the command below.'); }
  }
  return <div className="desktop-setup-action">
    <button className="primary" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(v => !v)}>Open desktop setup<Icon name="desktop" size={16}/></button>
    {open && <section id={panel} className="desktop-setup-help" aria-label="Desktop setup instructions">
      <h3>Sign in from the native app</h3><p>This browser preview cannot open a native provider session. The desktop app must be built and running first.</p>
      <ol><li>Install Rust and the native build tools listed in SETUP.md.</li><li>In the project folder, stop the preview server and run:</li></ol>
      <div className="desktop-launch-command"><code>npm run desktop</code><button className="secondary" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy command'}</button></div>
      <p>In the Quota desktop window, open Connect providers → Sign in. Pair the Edge / Chrome companion for browser-based sync, or use the in-app sign-in option for a standalone session.</p>
      {copyError && <p role="status">{copyError}</p>}
    </section>}
  </div>;
}
