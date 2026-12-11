# Quota desktop

A standalone Tauri v2 + React 19 + TypeScript + Tailwind v4 widget for Windows and macOS. In-app sync requires no browser extension; default-browser sync uses an optional companion. Neither mode needs a Quota cloud service, and there is no analytics. The browser view is a development preview; desktop account connections run in the installed app.

For ready-built downloads, see [GitHub Releases](https://github.com/Mahmoud-Elgendi/quota-widget/releases/latest). macOS 14+ universal DMG/app ZIP downloads support Apple Silicon and Intel; see the [Mac installation and signing guide](docs/macos.md). For illustrated setup and all settings screens, see the [visual walkthrough](docs/visual-guide.md). The Chrome extension is a separate edition documented in `extension/README.md`.

## Run

Install Node.js 24 LTS or newer, stable Rust through [rustup](https://rustup.rs/), and your platform's [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

- Windows: install Visual Studio Build Tools with **Desktop development with C++**, the Windows SDK, and the MSVC compiler. WebView2 Runtime is required.
- macOS: install Xcode Command Line Tools. **macOS 14+** is required for persistent, isolated WKWebView profiles. Build on a Mac.

```sh
npm ci
npm run desktop
```

The desktop launcher also checks Rust's standard user installation directory, so Cargo can be found from PowerShell sessions opened before Rust was installed. To check Cargo without launching the app, run `npm run desktop -- --check`. First launch opens the native connection wizard automatically when no provider preferences have been saved.

For frontend development only, run `npm run dev` and open <http://127.0.0.1:1420>. “Try preview” shows explicitly labeled fixtures without saving or notifying about sample data. Browser preview preferences are separate from native preferences.

The browser wizard shows **Open desktop setup** instead of a disabled provider sign-in button. It explains how to start the native app. Stop the preview server before running `npm run desktop`, since both use port 1420. Actual subscription authentication cannot be activated in the browser preview.

## Connect providers

Use **Connect provider** on the widget or **Connect providers** in Settings. For default-browser sign-in, first choose **Connect Edge / Chrome companion** and pair the browser profile holding your subscription. Allow the selected provider, sign in, return to the desktop wizard, and verify quota access before adding it. See [the full connection and troubleshooting guide](docs/browser-sign-in.md).

Browser cookies stay in the browser. The optional companion handles usage checks in the signed-in browser profile and sends only bounded usage JSON to the native app over an authenticated loopback connection. No provider cookie database is read or imported. Without a companion, choose **Use in-app sign-in for quota sync** to use Quota's isolated persistent provider profile. Browser mode never silently falls back to the unrelated app profile. Existing native sessions are preserved. ElevenLabs uses its official API key stored in the OS vault.

Open Settings using the widget's header controls or system tray. Enable providers, then save changes. The widget shows four providers per page; use the footer page button for additional providers. Its default window is 520 × 440, resizable down to 420 × 360. Drag the header to move it; unlock the padlock first if necessary. Drag the bottom-right grip or native window edges to resize. Content scales to fit the available height without scrolling; Settings scroll independently. Position is remembered, while window size currently resets on app restart. The isolated widget preview at `http://127.0.0.1:1420/?widget` uses sample data and the same fitting layout; authentication remains native-only.

- **ElevenLabs:** enter an API key and save. Rust requests the [official subscription API](https://elevenlabs.io/docs/api-reference/user/subscription/get). The key is stored in Windows Credential Manager or macOS Keychain and cannot be read through frontend IPC. “Remove saved key” removes it from the vault.
- **Claude:** Use a saved Quota sync session, or choose the explicit in-app sync sign-in and close that window before syncing. The adapter uses `/api/organizations/{organization_id}/usage`. Discovery prefers chat-capable subscription workspaces and excludes API-only organizations. When several chat workspaces exist, a matching `lastActiveOrg` hint from the isolated provider session can select the active one; otherwise use **Find workspaces** in the wizard or Claude settings and choose a workspace by name. Save the chosen endpoint after verification. A legacy organization without capability metadata is used only when unambiguous. These are undocumented endpoints; the updated discovery successfully retrieved two live quota windows in this workspace.
- **ChatGPT:** uses the selected in-app or paired-browser session to request `/api/auth/session`, then calls `/backend-api/wham/usage` with a short-lived bearer token. The token stays inside the provider page and is not stored in app preferences, sent through IPC, or logged. An optional workspace header comes from the session or its token claims. This reads the **Codex allowance included with a ChatGPT subscription**, not regular chat, image, or research allowances; windows are explicitly labeled Codex. The [OpenAI Codex client](https://github.com/openai/codex/blob/main/codex-rs/backend-client/src/client.rs) uses this internal usage route. The updated connection successfully fetched both rolling quota windows in this workspace. Existing blank ChatGPT endpoint settings are filled with the built-in route while preserving custom endpoints, manual windows, and billing metadata.
- **Google Flow:** uses `https://flow.google.com/` and observes the page's own read-only `nzlxg` credit response through its saved app session. The built-in `/__quota/flow-credits` setting selects this observer; it is not an HTTP endpoint to configure yourself. It does not replay RPC requests, click generation controls, or spend credits. Saved blank endpoints receive this default automatically. Only the reported AI credit balance is displayed; no subscription total, reset date, or daily image allowance is invented. Billing metadata can still be entered manually. The current response format is undocumented and can change. References: [Google Flow credits](https://support.google.com/flow/answer/16526234?hl=en), [Flow integration migration](https://github.com/ffroliva/gflow-cli/issues/795).
- **Cursor, Magnific, Midjourney:** isolated login windows and parsers are implemented, but no unverified quota endpoint is enabled by default. Supply the actual authenticated JSON endpoint and field mapping in Advanced, or use manual windows. Their fixture shapes are parser contracts, not a claim that a current vendor endpoint returns that exact payload.

A Chrome user-agent does **not** guarantee OAuth or Cloudflare will accept an embedded browser. If a provider rejects embedded login, this app does not bypass that restriction: use the browser companion or manual layer. Never paste session cookies or access tokens into preferences. Browser profiles retain authenticated cookies using the OS WebView's own storage.

## Repair an endpoint without recompiling

1. Inspect your own provider account's usage page with the provider/browser developer tools. Identify the read-only JSON request that supplies actual **subscription** quota. API billing and subscription quotas may be different products.
2. In Settings → provider → Advanced, set a relative URL such as `/api/usage`, or a full URL on that provider's **exact HTTPS origin**. Cross-origin endpoints and redirects are rejected; do not enter another service's URL.
3. Add one or two field mappings if its payload differs from the adapter contract. Dot paths traverse objects and arrays, e.g. `usage.windows.0.remaining`. Map the remaining value and total; enable “Value represents consumed quota” for used counts. A reset field accepts ISO timestamps or Unix **seconds**. For percent quotas, the total field should contain 100.
4. Save and use Sync All. Missing, malformed, zero-limit, HTML, oversized, and expired-session responses preserve the last valid data with an error/expired indicator. Reconnect expired web sessions directly from their card.

Leaving an endpoint blank disables automatic fetches except for ChatGPT and Google Flow, whose blank legacy settings restore their built-in routes. Disable a provider or choose manual tracking to stop its automatic sync. ElevenLabs always uses its fixed official URL and does not permit an override that could disclose the API key. Provider configuration and parsing live in `src/adapters/<provider>.ts`; Flow's page-response observer is in `src-tauri/src/flow_worker.js`. Adding a provider also requires registering its ID and adapter in the shared union/registry.

## Manual metadata

Each provider supports optional renewal date, reset-bank count and expiry, and up to two manual quota windows. Manual windows replace synced windows until removed; they are always marked MANUAL. Reset timestamps update countdown text locally once per minute; reaching a timestamp never invents newly available quota. Date-only renewal and bank dates are stored at noon UTC and used as reminder dates, not exact contractual expiry instants. Use the datetime field for precise quota resets.

## Storage, lifecycle, notifications

Native state is saved atomically in `state.json` under the OS app-data folder for `app.quota.desktop`. Windows sessions use `sessions/<provider>` with stable named profiles; macOS uses stable WKWebsiteDataStore profile identifiers. Frontend state never contains an API key. There is no store plugin: the small Rust JSON store supplies persistence and alert deduplication without another dependency.

Only bundled `main` and `settings` windows have IPC capabilities. Remote login and sync windows have none; commands also reject callers with other window labels. Worker fetches are same-origin with credentialed cookies, no redirect following, a 256 KiB response cap, nonce-checked URL interception, and a 20-second Rust timeout. Navigation results are cancelled and destruction is queued immediately; cleanup also runs after timeout/error. Providers sync sequentially to limit peak WebView usage. The main widget remains alive for timers and notifications, even when hidden; closing Settings releases that WebView.

Alert claims are persisted before OS delivery, so a restart cannot replay a completed claim. Delivery errors release the claim for retry. A crash between claim and OS delivery can miss an alert rather than duplicate it. Without a provider-supplied reset timestamp, the adapter cannot identify future cycles; undated low-quota/reset alerts deduplicate within the single known cycle. The OS can suppress notifications through Focus/DND or app permissions; use the test notification button to check delivery.

Position is restored only if it intersects a current monitor, with a Center Widget recovery action. Lock Position controls app drag regions. Windows uses tool-window styles and bottom Z order; macOS sets desktop window level. These are desktop-layer placements, not Explorer WorkerW parenting, and OS desktop/show-desktop behavior still needs native validation. macOS private transparency APIs can affect App Store eligibility; direct distribution is the intended route.

## Verify

```sh
npm test
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
```

`.github/workflows/verify.yml` runs frontend and Rust checks plus native application builds on Windows and macOS when pushed to GitHub. No CI run has been triggered from this workspace.

## Build installers

Run on Windows:

```sh
npm run tauri build -- --bundles nsis,msi
```

Run on macOS:

```sh
npm run tauri build -- --bundles app,dmg
```

Outputs are under `src-tauri/target/release/bundle/`. The published Windows installer is self-signed as `365-Xperts Ltd`. Signing keys and certificates are excluded from the public source; use your own signing identity for independent builds. See [signing notes](signing/README.md). macOS signing/notarization credentials are not provisioned. Icons can be regenerated with `python scripts/generate-icons.py`.

## Validation in this workspace

- Frontend and Chrome extension production builds passed; all 115 shared/extension tests passed. Tests cover provider parsing, routing, session boundaries, manual metadata, Flow responses, size limits, and sync-tab cleanup on success/failure/timeout.
- Browser inspection verified four-card and expanded seven-provider layouts and manual quota save/reload persistence. Test manual data was removed afterward.
- The compact widget preview was inspected at 520 × 440 and 420 × 360: document dimensions matched each viewport with no scroll overflow, and the footer remained visible. Paging reached the other three sample providers. Native resize permissions compile; physical drag/resize interactions still require OS validation.
- The connection wizard's provider selection, browser sign-in boundary, validation, manual save, completion screen, and provider-settings handoff were exercised in the preview. Direct provider-specific wizard links were checked.
- Windows validation used stable Rust/Cargo with Visual Studio 2022 Build Tools, MSVC, and the Windows SDK. Sources: [Rust installation](https://rust-lang.org/tools/install/) and [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/).
- Windows `cargo check`, strict Clippy, formatting, and all 5 native tests passed. The native app compiled and launched. Claude, ChatGPT (Codex), and Google Flow quota responses were verified through saved desktop sessions. The Windows installer was built and self-signed. macOS CI builds/tests passed; the universal Mac packages additionally passed architecture, signature, disk-image, minimum OS, and native startup checks in [run 48521060433](https://github.com/Mahmoud-Elgendi/quota-widget/actions/runs/48521060433). Other providers, notification delivery, desktop placement/drag/resize, memory usage, clean-device installation, and hands-on macOS provider flows still need validation. This is an early release.

For release validation, connect each provider on both operating systems; test login expiry, endpoint changes, malformed data, network failure, and timeout. Confirm no `sync-*` windows remain after every attempt; close Settings and login windows, then measure the whole app process tree at idle and during sequential sync. Record actual RAM rather than assuming that destroying WebViews implies a specific budget.

### Browser connection fix � 0.1.1

Default-browser sign-in now uses the optional Edge/Chrome companion. Automated validation covers all six web providers through actual authenticated loopback HTTP and extension tab dispatch, with profile isolation, single-use pairing, cancellation cleanup, and offline handling. See [browser setup](docs/browser-sign-in.md) for installation, permission prompts and troubleshooting. The older live provider checks above used saved in-app sessions; they are not proof of live companion authentication.
