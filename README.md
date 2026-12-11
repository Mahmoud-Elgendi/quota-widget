<p align="center"><img src="docs/assets/banner.svg" alt="Quota — A little more headroom. Created by Mahmoud Elgendi with 365 Xperts Ltd." width="100%"></p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-D3DFBE?labelColor=29292c"></a>
  <a href="https://github.com/Mahmoud-Elgendi/quota-widget/releases"><img alt="Download Quota" src="https://img.shields.io/badge/downloads-free-D3DFBE?labelColor=29292c"></a>
  <a href="https://github.com/Mahmoud-Elgendi/quota-widget/actions/workflows/verify.yml"><img alt="Build checks" src="https://github.com/Mahmoud-Elgendi/quota-widget/actions/workflows/verify.yml/badge.svg"></a>
</p>

**Your AI subscriptions, at a glance.** Quota puts rolling usage windows, credit balances, reset timers, and renewal reminders in one quiet desktop widget or Chrome popup.

Created by **[Mahmoud Elgendi](https://github.com/Mahmoud-Elgendi)** with **365 Xperts Ltd**. Free to use, share, and modify under the [MIT license](LICENSE). No Quota account, hosted backend, analytics, or paid Quota plan. Your AI providers' subscriptions and terms still apply.

## Get Quota

**[Download the latest release](https://github.com/Mahmoud-Elgendi/quota-widget/releases/latest)**

| Edition | Installation |
| --- | --- |
| Windows x64 | Download `Quota_0.1.1_x64-setup.exe`, run setup, then connect your providers. Per-user installation normally needs no admin rights. Internet is needed if setup must install WebView2. |
| Chrome | Download `Quota-Chrome-0.1.1.zip`, extract it, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the folder containing `manifest.json`. Keep that folder in place. |
| macOS 14+ · Apple Silicon + Intel | Download `Quota_0.1.1_universal.dmg`, open it, and drag Quota into Applications. An app ZIP is also available. See [Mac installation and signing notes](docs/macos.md). |

**Early release:** the Windows installer is self-signed as `365-Xperts Ltd`; other PCs do not automatically trust that certificate, and Windows may warn. The Mac build is ad-hoc signed, not Apple Developer ID signed or notarized; Gatekeeper may block the first launch. Managed devices may require IT approval. The Chrome build is an unpacked extension, not a Chrome Web Store listing. Android is not supported.

## A small place for your headroom

<p align="center"><img src="docs/screenshots/widget.jpg" alt="Compact Quota widget showing labeled sample usage for Claude, ChatGPT Codex, Magnific, and Google Flow" width="520"></p>

*Shared widget UI rendered in its browser preview. Sample data, not a native desktop capture or a provider entitlement claim.*

- **Compact and movable.** Starts at 520 × 440; drag the header to move, unlock the padlock if needed, and drag the bottom-right grip to resize. Content fits without widget scrollbars; extra providers use pages.
- **Guided connections.** Choose a provider, sign in to your subscription, verify quota access, and add it to your workspace. A successful fetch is required before automatic tracking is verified.
- **Live countdowns.** See upcoming resets without opening a dashboard. Reaching a timer never invents more available quota.
- **Metadata you control.** Add renewal dates, reset-bank counts/expiry, and one or two manual quota windows per provider.
- **Useful notifications.** Low quota, reported resets, expiring banks, and desktop session attention. OS/browser permissions and notification settings apply.
- **Local by design.** Desktop sessions are isolated per provider. ElevenLabs desktop keys use the OS credential vault; extension keys stay in browser-session storage.

## Provider support — what is actually tracked

| Provider | Automatic data | Notes |
| --- | --- | --- |
| Claude | Rolling subscription usage windows | Discovers chat-capable workspaces; select a workspace if you have several. |
| ChatGPT | **Codex** allowance included with the subscription | Does not infer ordinary chat, image, or research limits. |
| Google Flow | AI credit balance | No plan total, daily image allowance, or reset date is invented. |
| ElevenLabs | Characters/credits and reset timestamp | Uses the official subscription API and your API key. |
| Cursor, Magnific, Midjourney | Manual tracking; advanced endpoint override | No current automatic endpoint is enabled by default. |

Manual metadata is available for every provider. Several web endpoints are undocumented and may change. Errors preserve the last successful data and expose a reconnect/settings indicator.

**Desktop login:** choose **Connect Edge / Chrome companion** to pair your browser profile, sign in there, and verify usage through that browser. Browser cookies stay in the browser. For standalone operation without a companion, choose **Use in-app sign-in for quota sync**. See the [browser connection guide](docs/browser-sign-in.md). ElevenLabs uses its API key; manual tracking remains available.

**Chrome login:** the extension uses your current Chrome profile's sessions and asks for site access provider by provider. It can run independently or act as the desktop browser companion. Desktop and popup settings remain separate.

## Chrome and setup previews

<p align="center"><img src="docs/screenshots/chrome.jpg" alt="Quota Chrome popup with 365 Xperts Ltd branding and sample quotas" width="520"></p>

<details><summary>View the connection wizard</summary>
<p><img src="docs/screenshots/connect.jpg" alt="Quota connection wizard provider selection screen with desktop preview boundary" width="880"></p>
</details>

*All screenshots use explicitly labeled sample/preview screens. [Chrome setup and permissions](extension/README.md) · [Full desktop setup](SETUP.md)*

### Setup and settings walkthrough

The [complete visual guide](docs/visual-guide.md) covers provider selection, sign-in, automatic verification, manual quota entry, completion, general settings, billing/reset-bank metadata, API keys, and advanced endpoints. It distinguishes browser previews from native authentication and shows a real manual-tracking completion example.

<details><summary>View general settings and notifications</summary>
<p><img src="docs/screenshots/settings-general.jpg" alt="General settings, sync interval, position lock, notifications, and company credits in the browser design preview" width="800"></p>
</details>

<details><summary>View provider settings and manual quotas</summary>
<p><img src="docs/screenshots/settings-provider.jpg" alt="Provider settings with illustrative manual quota and billing metadata" width="800"></p>
</details>

[Open all process and settings screenshots →](docs/visual-guide.md)

## Build from source

Desktop prerequisites: Node.js 24+, stable Rust, and [Tauri's native prerequisites](https://v2.tauri.app/start/prerequisites/). Windows development needs MSVC Build Tools and the Windows SDK; macOS needs Xcode Command Line Tools. These tools are not required to use the Windows installer.

```sh
npm ci
npm run desktop
```

For the Chrome extension:

```sh
npm ci
npm run extension:build
```

Load the resulting `extension-dist` folder in Chrome. `npm run dev` is a desktop **design preview**, and `npm run extension:dev` serves the extension **design preview**. Neither preview connects accounts. The desktop launcher finds Rust's standard user installation even from an older PowerShell session.

Run checks with `npm test`, `npm run build`, and `npm run extension:build`. Native checks, packaging commands, and platform limits are documented in [SETUP.md](SETUP.md). GitHub Actions checks Windows and macOS builds; a passing CI build does not validate real-provider login or OS behavior.

## About 365 Xperts Ltd

[365 Xperts Ltd](https://365-xperts.com/) provides ERP, data analytics, AI integration, enterprise support, and technical training, with a focus on GCC enterprises. Services include Microsoft Dynamics 365, Odoo, Power BI, and Azure-based data solutions.

**Contact:** [sales@365xperts.com](mailto:sales@365xperts.com) · [Project enquiry form](https://365-xperts.com/#contact) · [Company profile, services, and address](docs/365-xperts.md)

## Contribute and report issues

Bug reports and adapter fixes are welcome. See [contributing](CONTRIBUTING.md), [security and privacy](SECURITY.md), [credits](CREDITS.md), and [brand guidelines](docs/brand-guidelines.md).

Quota is independent software. Provider names and logos belong to their respective owners. No provider endorsement is implied. Third-party subscriptions, availability, and usage limits are outside this project's control.
