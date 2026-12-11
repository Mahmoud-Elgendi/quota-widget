import { adapterById } from '../src/adapters';
import { permission, provider } from './model';
import { pairDesktop } from './desktopBridge';
const button = document.getElementById('connect') as HTMLButtonElement;
const status = document.getElementById('status')!;
const [ticket, value] = location.hash.slice(1).split('/');
history.replaceState(null, '', location.pathname);
try {
  const id = provider(value);
  if (id === 'elevenlabs' || !/^[a-f0-9]{32}$/.test(ticket)) throw new Error('Reopen pairing from the desktop app.');
  document.getElementById('description')!.textContent = `Allow the companion to check ${adapterById[id].name} usage in this browser profile, then sign in to your subscription.`;
  button.disabled = false;
  button.addEventListener('click', () => {
    // Permission request is directly inside a real user gesture.
    void chrome.permissions.request({ origins: [permission(id)] }).then(async allowed => {
      if (!allowed) throw new Error('Provider site access was declined. Click again to allow it.');
      button.disabled = true;
      await pairDesktop(ticket, id);
      await chrome.runtime.sendMessage({ type: 'desktop_wake' });
      status.textContent = 'Browser connected. Return to Quota desktop, click Sign in to open your provider, then verify usage after signing in.';
      button.textContent = 'Browser connected';
    }).catch(e => { status.textContent = e instanceof Error ? e.message : 'Connection failed.'; button.disabled = false; });
  });
} catch (e) { status.textContent = e instanceof Error ? e.message : 'Invalid pairing link.'; }
