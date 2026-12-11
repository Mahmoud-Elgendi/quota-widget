# Quota setup and settings — a visual guide

These screenshots show the actual shared UI in its **browser design preview**. They are not native macOS screenshots or proof of a successful provider sign-in. Authentication and native controls work in the installed app. Sample quotas and dates are illustrative; no private account or API-key data is shown.

## 1. Choose a provider

Open Settings → **Connect providers**. Choose an existing subscription, then continue. Check the [provider support table](../README.md#provider-support--what-is-actually-tracked) before selecting automatic tracking.

![Choose a provider in the connection wizard](screenshots/connect.jpg)

## 2. Sign in to the subscription

In the installed desktop app, first pair the **Edge / Chrome companion** for browser-based usage checks, then sign in in that browser profile and verify quota access. Browser cookies stay in the browser. Alternatively use **Use in-app sign-in for quota sync** without an extension. Follow the [current browser connection guide](browser-sign-in.md); screenshots below show the 0.1.0 browser preview and do not show the new 0.1.1 companion controls. The preview's **Open desktop setup** action does not authenticate the desktop app.

![Sign-in step in the desktop design preview](screenshots/setup-sign-in.jpg)

ElevenLabs instead uses an API key. Its desktop key stays in the OS credential vault; never include it in screenshots or issue reports.

## 3. Verify automatic quota access

Use **Check saved app session**, then **Verify quota access**. Automatic tracking requires a successful fetch before **Add to my widget** becomes available. Claude can discover subscription workspaces; use **Find workspaces** if you have several. This preview deliberately disables the actual fetch and does not show a fabricated success.

![Automatic verification and Claude workspace controls](screenshots/setup-verification.jpg)

## 4. Or enter a manual quota

Choose **Manual tracking** for any provider whose allowance is unavailable. Enter a label, unit, remaining quota, and total, then add the provider. This example enters an illustrative 71% monthly balance for Cursor. Manual values stay fixed until you edit them.

![Manual quota entry with sample values](screenshots/setup-manual.jpg)

## 5. Finish setup

The example below confirms **manual tracking**, not a verified live connection. Choose **Done** to open provider settings or **Connect another** to add more providers. Automatic connections use their verified quota and configured refresh interval.

![Completed manual tracking example](screenshots/setup-ready.jpg)

## 6. General settings and notifications

Set the sync interval, position lock, startup preference, notification types, and low-quota threshold. Unlock the padlock before dragging the widget's header. **Center widget on screen** recovers its position. Native-only controls are disabled in browser previews. Values shown here are example workspace preferences, not a statement of defaults.

![General settings, alerts, and project credits](screenshots/settings-general.jpg)

## 7. Provider metadata and manual windows

Use provider settings to show/hide a card, add a renewal date or reset bank, and edit up to two manual windows. Manual windows replace synced windows until removed. Save your changes. Date-only renewal/bank fields are reminder dates, not exact contractual expiry times.

![Provider settings with illustrative manual quota and reset-bank details](screenshots/settings-provider.jpg)

## 8. ElevenLabs API key

Enter your own key and save. The field is empty in this screenshot. **Remove saved key** deletes it from the desktop credential vault. The Chrome edition keeps keys only in browser-session storage and needs the key again after Chrome exits.

![ElevenLabs API-key settings with no key displayed](screenshots/settings-api-key.jpg)

## 9. Advanced endpoint repair

Use a read-only JSON endpoint on the provider's exact HTTPS origin. Custom field mappings can describe one or two windows when the payload differs from the built-in parser. Do not enter auth/session endpoints or paste cookies and bearer tokens. Flow's built-in marker selects its page balance observer; it is not a URL you need to discover.

![Advanced endpoint settings in the desktop design preview](screenshots/settings-advanced.jpg)

## Chrome edition

The extension uses the current Chrome profile's sessions. Choose **Connect & manage**, grant access for that provider, sign in, then verify. It runs independently of the desktop app. See the [Chrome setup guide](../extension/README.md) for installation, host permissions, key storage, alarms, and known limits.

![Chrome popup with labeled sample data](screenshots/chrome.jpg)

For installation on a Mac, see the [macOS guide](macos.md). For complete configuration details, see [SETUP.md](../SETUP.md).
