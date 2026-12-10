# 365-Xperts Ltd self-signing

The published Windows release is self-signed as `365-Xperts Ltd`. Private keys, exported certificates, and the local signing configuration are excluded from the public source. The maintainer's non-exportable private key remains in their Windows user's Personal certificate store. No trusted root or trusted publisher is installed by the app.

To rebuild with an already provisioned local certificate and ignored `signing/selfsigned.config.json`, run from the project directory:

```powershell
$env:PATH = (Join-Path $env:USERPROFILE '.cargo\bin') + ';' + $env:PATH
npm run tauri build -- --bundles nsis --config signing/selfsigned.config.json
```

The configuration selects the certificate by thumbprint and requests SHA-256 signing with an RFC 3161 timestamp. Installation remains per-user. The key is required to sign future releases and cannot be transferred using the `.cer` file. Another build PC needs a separately provisioned signing certificate and configuration.

For an independent build, use your own publisher identity and certificate. Create a local configuration with this structure, replacing the thumbprint with your own certificate's public thumbprint:

```json
{
  "bundle": {
    "publisher": "Your publisher name",
    "windows": {
      "certificateThumbprint": "YOUR_CERTIFICATE_THUMBPRINT",
      "digestAlgorithm": "sha256",
      "timestampUrl": "http://timestamp.digicert.com",
      "tsp": true,
      "nsis": { "installMode": "currentUser" }
    }
  }
}
```

A self-signed publisher name is a local assertion, not verified company identity. Other PCs do not automatically trust this certificate, and SmartScreen warnings can remain. Trust deployment is a separate security decision for the PC owner or IT administrator; this project does not change trust settings automatically.

Transfer the setup `.exe` to install the app. A certificate file is not an additional installation requirement. Any organization-managed certificate trust deployment is a separate IT decision.

The December 10, 2026 installer and standalone release executable have SHA-256 Authenticode signatures from `CN=365-Xperts Ltd, O=365-Xperts Ltd`, certificate thumbprint `76315269E2551EA06F186321AB0F4847B7B472F1`, with a DigiCert timestamp. Certificate expiry is December 10, 2029. Verification reports an untrusted root, as expected without adding this self-signed certificate to a trust store. Tauri may restore an unsigned standalone executable after bundling; the separate release executable was signed again after the installer build. The app embedded in the installer was signed by the bundler before packaging.
