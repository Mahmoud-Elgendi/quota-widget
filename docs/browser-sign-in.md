# Sign in with Edge or Chrome

Quota remains a native Windows/macOS desktop app. Version 0.1.1 adds an optional browser companion for people who prefer their regular browser for subscription sign-in. In-app sign-in continues to work without an extension.

## Update both parts

1. Install the current desktop release from [GitHub Releases](https://github.com/Mahmoud-Elgendi/quota-widget/releases/latest).
2. Extract the matching `Quota-Chrome-0.1.1.zip` into a permanent folder. In **Edge**, open `edge://extensions`; in **Chrome**, open `chrome://extensions`. Enable Developer mode and choose **Load unpacked**, selecting the folder containing `manifest.json`. If already installed, replace the files in its existing folder and click **Reload**. Accept the new loopback-site access if the browser disables the updated companion pending approval. Enterprise browser policy may prevent installation.
3. In Quota desktop, choose **Connect providers**, select a provider, then **Connect Edge / Chrome companion**. This opens a connection page in your default browser. Install the companion in that exact browser profile, then open a fresh connection page from Quota if necessary.
4. Click **Connect Quota companion**, then **Allow usage checks & connect** in the companion tab. Allow access to the selected provider. The page confirms that this browser is connected.
5. Return to Quota desktop. Wait for **Browser companion connected**, click **Sign in to [provider]**, finish sign-in in the provider tab, return to Quota, then click **I've signed in**. Click **Verify quota access** and add the provider after verification succeeds.

Repeat the provider permission step for each provider you want to connect. Only one browser profile is paired at a time. Pairing Edge after Chrome replaces the previous profile connection. Keep the paired browser running for scheduled updates. The companion also works independently as a browser popup; desktop and popup settings remain separate.

## What changed

Earlier versions opened a provider website in your default browser but performed desktop usage checks through an unrelated embedded WebView profile. Successful website sign-in therefore could not authenticate the desktop check. Merely opening a page was never an OAuth callback or a transfer of cookies.

Browser mode now sends desktop usage jobs to the paired companion. It opens temporary inactive provider tabs **inside that signed-in browser profile**, checks usage, and closes those tabs on success, error, or its 20-second deadline. Desktop requests allow up to 45 seconds for worker wake-up and delivery. In-app mode uses the existing isolated persistent WebView profile instead; browser mode never silently falls back to it.

No cookies, passwords, or provider bearer tokens are imported into Quota. The companion receives only same-origin, allowlisted provider jobs. A single-use connection code expires after five minutes. The persistent desktop pairing credential lives in the OS vault; its browser counterpart lives in extension local storage restricted to trusted extension pages. This is a **Quota connection credential**, not a provider login token. Requests use authenticated loopback HTTP at `127.0.0.1:47831`, not a hosted service. The listener rejects other hosts, website origins, invalid extension identities, oversized responses, stale job results, and credential-shaped payloads. A paired browser can return usage data; pair only a profile you control. General settings includes **Disconnect browser companion** to revoke the connection.

## Troubleshooting

- **No companion button on the connection page:** install/reload version 0.1.1 in the browser profile containing that page, then open a fresh pairing page from Quota. Do not install it in one browser and sign in through another.
- **Pairing expired:** reopen **Connect Edge / Chrome companion**. The code is single-use and expires after five minutes. Reloading the connection page removes the code, so reopen it from the app to retry.
- **Companion offline:** open the paired browser and allow up to 30 seconds for its worker to resume, or pair again. Confirm Quota desktop is running and security software has not blocked its loopback listener. Do not expose the port to the network. If it is busy, close other Quota instances and restart.
- **Provider site access declined/removed:** reconnect that provider through the companion to grant its site permission. Quota does not request all-sites or cookies API access.
- **401/403 or a login/challenge page:** complete sign-in in the paired browser profile, then retry verification. Browser pairing alone does not sign into the provider or prove a paid subscription.
- **Quota endpoint missing:** Cursor, Magnific, and Midjourney currently need a verified same-origin usage endpoint and matching parser, or manual tracking. Authentication does not invent an undocumented endpoint. Claude, ChatGPT Codex, and Flow have built-in readers, which upstream services may change.
- **ElevenLabs:** use its API key flow; website sign-in cannot replace the official API key. The desktop key remains in the OS credential vault.
- **Prefer no extension:** choose **Use in-app sign-in for quota sync**, sign in in the Quota provider window, and continue to verification. Some providers may refuse embedded OAuth; use the companion or manual tracking in that case.

## Validation

Automated coverage exercises the actual HTTP job/result transport for all six web providers, extension dispatch into main-world provider tabs, same-origin enforcement, offline behavior, temporary-tab cleanup, and authentication/origin boundaries. Live sign-in, browser permission prompts, and provider endpoints still need verification in your own account/profile; these automated tests do not claim live account access.
