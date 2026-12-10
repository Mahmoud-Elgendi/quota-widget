# Security and privacy

Quota is early-release software that accesses subscription accounts. Use it only with accounts you own or are authorized to use. It has no Quota cloud service, analytics, remote code delivery, or automatic browser-cookie import.

Desktop provider windows have no extension IPC privileges. Fetches are restricted to the provider's HTTPS origin, bounded in size/time, and temporary workers are destroyed. ElevenLabs keys use Windows Credential Manager or macOS Keychain. OS WebView profiles retain authenticated sessions locally.

The Chrome extension requests provider host access separately and restricts privileged messages to its own pages. It does not request the cookies API, browsing history, or all-sites access. Quota settings and caches remain in local extension storage; the ElevenLabs key uses session storage, which is not an OS keychain. Disconnecting removes that provider's host grant and cached quota. No desktop/extension account synchronization is implemented.

The Windows release is self-signed, not publicly CA-validated. The installer does not install a trusted root certificate. Do not turn off Windows security protections to install it. The macOS release has an ad-hoc signature, not an Apple Developer ID signature or notarization approval. Gatekeeper and managed-device policies may block it; see [Mac installation notes](docs/macos.md). Unpacked Chrome extensions may be blocked on managed devices.

Do not disclose vulnerabilities with credentials or account data in public issues. If GitHub's **Report a vulnerability** option is available for this repository, use that private channel. Otherwise open a minimal issue requesting a private contact route, without exploit details or secrets. A response time or dedicated security support service is not guaranteed.
