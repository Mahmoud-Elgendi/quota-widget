# Contributing

Thanks for helping improve Quota. Open an issue with the edition (desktop or Chrome), OS/browser version, provider, expected behavior, and the error message. Remove account identifiers and private data from screenshots or logs.

Never post session cookies, authorization headers, API keys, tokens, browser profiles, certificate private keys, or a complete authenticated network capture.

For a provider fix, start with `src/adapters/<provider>.ts`. Desktop page workers live in `src-tauri/src/worker.js` and `flow_worker.js`; Chrome transport lives in `extension/`. Parsers are shared. Preserve the same-origin boundary, response-size limit, timeout cleanup, and last valid quota on error. Do not infer an allowance that a provider does not actually report.

Use the existing minimal dependencies and run `npm test`, `npm run build`, and `npm run extension:build`. Run Rust formatting, tests, and Clippy when changing native code. Add focused tests for changed parsing, session handling, or lifecycle behavior. Mark previews as sample data and do not persist them as real usage.

By submitting a contribution, you agree to license it under the project's MIT license. Provider trademarks and dependency licenses are separate from the project license.
