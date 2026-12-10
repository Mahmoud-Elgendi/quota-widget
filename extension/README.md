# Quota for Chrome · 365-Xperts Ltd

This Manifest V3 extension runs independently of the Windows/macOS desktop app. It uses the current Chrome profile's provider sessions; no desktop install, local server, browser-cookie import, or native messaging host is required. Desktop and extension settings do not sync.

## Install on another PC

1. Extract `Quota-Chrome-0.1.0.zip` to a folder you will keep on that PC.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Choose **Load unpacked**, then select the extracted folder containing `manifest.json`.
4. Pin **Quota · 365-Xperts Ltd** using Chrome's Extensions menu.
5. Open Quota, choose a provider, grant access to that provider, sign in to the subscription, and return to **Verify quota access**. The open-in-tab button gives setup more space.

This is an unpacked developer distribution, not a Chrome Web Store listing or enterprise deployment. Managed browsers may block developer extensions. Keep the extracted folder in place. To update, replace its contents and press **Reload** on the extension card. Publishing to the Web Store is a separate step and has not been performed. The Windows self-signed certificate does not sign Chrome extensions.

## Provider support

- Claude discovers subscription workspaces and reads rolling usage. **Find workspaces** handles multiple personal/team workspaces.
- ChatGPT reads the Codex allowance included with a subscription; it does not infer ordinary chat, research, or image limits. Short-lived session bearer tokens stay in the provider page and are not returned or stored.
- Flow observes the page's own `nzlxg` balance reply using the desktop adapter's tested observer. No generation requests, RPC replay, or credit spending. It reports only the balance; no plan total/reset is invented.
- ElevenLabs uses its fixed official subscription API. Its API key stays in Chrome's session storage, restricted to trusted extension contexts. Re-enter it after Chrome exits. Quota never writes the key to local/sync storage. Browser session memory is not the OS keychain.
- Cursor, Magnific, and Midjourney support manual tracking and optional same-origin JSON endpoint overrides using the existing adapter contracts. No current automatic endpoint is claimed for these providers.
- All providers support one/two manual quota windows, renewal dates, and reset-bank counts/expiry dates. Provider parsers are shared with the desktop app.

## Privacy and lifecycle

Only `storage`, `scripting`, and `alarms` are requested at installation. Host access is requested separately for each selected provider; notification permission is optional. There is no cookies API permission, browsing-history permission, all-sites access, external messaging, analytics, remote code, or hosted account service. `Disconnect & remove access` disables the provider, removes its cached quota/errors, removes its site grant, and forgets its session API key if applicable. Manual settings remain for reconnecting.

Automatic checks run sequentially every 15 minutes while Chrome is running. Each uses a temporary inactive tab in the current Chrome profile; it is closed on success, failure, or the 20-second deadline. Existing user tabs are never navigated, reloaded, or closed. Chrome can delay alarms while asleep. Provider pages/challenges can reject automated reads; open the sign-in page, complete the challenge yourself, and retry, or use manual tracking. Last successful quotas are retained on errors and show a status indicator. Local countdowns never invent refreshed quota.

Optional Chrome notifications cover low quota (15%), reported reset times, and reset banks expiring within 48 hours. Duplicate alerts are suppressed per known cycle. Chrome/OS notification settings can suppress delivery.

## Build and verify

```powershell
npm ci
npm run extension:build
npm test
npm run extension:dev
```

The build creates `extension-dist` with bundled local JavaScript, CSS, and an icon. `extension:dev` serves the extension UI preview at `http://127.0.0.1:1421`; it explicitly displays sample data and disables provider access. Use Chrome's Load unpacked flow to exercise the real extension APIs. No real-provider Chrome extension verification or Web Store review is claimed until recorded separately.

Validation on December 10, 2026: TypeScript and production builds passed, along with 115 shared/extension tests. Tests exercise page fetches, workspace discovery, session/host boundaries, accidental credential endpoint rejection, manual validation, API-key session storage, retained quotas on errors, and temporary-tab cleanup after success/failure/timeout. The popup, provider chooser, Flow setup, and manual form were visually inspected in the browser preview. Real-provider Chrome extension operation, live permission prompts, alarms, and Chrome notification delivery still require validation after loading the extension.
