# Quota for macOS

Quota targets **macOS 14 or newer**. The universal build contains native **Apple Silicon (arm64)** and **Intel (x86_64)** executables in the same app bundle. It does not need Node.js, Rust, or the desktop source folder after installation.

## Install

1. Download `Quota_0.1.0_universal.dmg` from the [v0.1.0 release](https://github.com/Mahmoud-Elgendi/quota-widget/releases/tag/v0.1.0).
2. Open the disk image and drag **Quota.app** into **Applications**.
3. Eject the disk image and open Quota from Applications.
4. Connect providers using the app's wizard. Desktop sync sessions are separate from Safari, Chrome, and Edge sessions.

`Quota_0.1.0_universal.app.zip` is also provided as an alternative archive of the app. Extract it and move Quota.app into Applications. `SHA256SUMS-macos.txt` contains hashes for both Mac downloads.

## Signing and Gatekeeper

This release has an **ad-hoc code signature**. It is not signed with an Apple-issued Developer ID and is not notarized. The Windows `365-Xperts Ltd` certificate cannot provide Apple Developer ID trust. macOS can block the first launch or show an unidentified-developer warning.

If you choose to trust the downloaded app, follow [Apple's guidance for safely opening apps on your Mac](https://support.apple.com/en-us/102445). Availability can depend on device policy; managed Macs may require IT approval. Do not disable Gatekeeper or other system protections. A build and a valid ad-hoc signature do not guarantee acceptance by every Mac's security policy.

## Build and validation

The [macOS release workflow](../.github/workflows/build-macos.yml) runs on a GitHub-hosted Mac and accepts a release tag or commit. It builds both architectures, checks the universal binary with `lipo`, verifies the code signature and disk image, records the minimum macOS version, and performs a native startup smoke test. Artifacts include signature, architecture, source-commit, and startup-check reports.

A startup smoke test checks that the process remains running; it does not verify every window, provider login, notification, desktop placement, or interaction. Browser screenshots in the [visual guide](visual-guide.md) show the shared UI and are explicitly labeled as previews. Real-provider desktop validation on Windows does not establish macOS provider compatibility.

The v0.1.0 Mac packages passed these checks in [GitHub Actions run 48521060433](https://github.com/Mahmoud-Elgendi/quota-widget/actions/runs/48521060433): 115 tests, both CPU architectures, the ad-hoc signature, disk-image integrity, macOS 14 minimum version, and an eight-second native startup smoke test. The downloaded app ZIP was independently checked for both Mach-O slices, executable permissions, bundle metadata, and matching SHA-256 hashes.

To build locally on a Mac:

```sh
npm ci
rustup target add aarch64-apple-darwin x86_64-apple-darwin
APPLE_SIGNING_IDENTITY=- npm run tauri build -- --target universal-apple-darwin --bundles app,dmg
```

For publicly trusted distribution, maintainers must separately provision an Apple Developer ID certificate and notarization credentials. None are required or supplied for this ad-hoc build. See [Tauri's macOS signing documentation](https://v2.tauri.app/distribute/sign/macos/).
