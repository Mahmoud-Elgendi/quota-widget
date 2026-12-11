// This isolated script has no privileged command channel from arbitrary pages.
if (window.top === window && location.origin === 'http://127.0.0.1:47831' && location.pathname === '/connect' && /^#[a-f0-9]{32}\/(claude|chatgpt|cursor|magnific|midjourney|google_flow)$/.test(location.hash)) {
  const hash = location.hash;
  history.replaceState(null, '', '/connect'); // Remove the one-time code from browser history.
  const container = document.getElementById('quota-companion');
  if (container) {
    container.replaceChildren(); const button = document.createElement('button'); button.textContent = 'Connect Quota companion';
    button.addEventListener('click', () => {
      button.disabled = true;
      void chrome.runtime.sendMessage({ type: 'desktop_pair_page', hash }).then(() => { button.textContent = 'Continue in the companion tab'; }).catch(() => { button.disabled = false; button.textContent = 'Retry companion connection'; });
    });
    container.append(button);
  }
}
