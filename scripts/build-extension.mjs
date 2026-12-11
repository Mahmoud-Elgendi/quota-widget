import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const source = path.join(root, 'extension'); const outDir = path.join(root, 'extension-dist');
await build({ configFile: false, root: source, base: './', plugins: [react(), tailwindcss()], build: { outDir, emptyOutDir: true, target: 'chrome120', rollupOptions: { input: [path.join(source, 'popup.html'), path.join(source, 'pair.html')] } } });
await build({ configFile: false, root: source, build: { outDir, emptyOutDir: false, target: 'chrome120', lib: { entry: path.join(source, 'pairRelay.ts'), name: 'QuotaPairRelay', formats: ['iife'], fileName: () => 'pair-relay.js' } } });
await build({ configFile: false, root: source, build: { outDir, emptyOutDir: false, target: 'chrome120', lib: { entry: path.join(source, 'background.ts'), formats: ['es'], fileName: () => 'background.js' } } });
await build({ configFile: false, root: source, build: { outDir, emptyOutDir: false, target: 'chrome120', lib: { entry: path.join(source, 'flowRelay.ts'), name: 'QuotaFlowRelay', formats: ['iife'], fileName: () => 'flow-relay.js' } } });
const original = await readFile(path.join(root, 'src-tauri/src/flow_worker.js'), 'utf8');
const finish = 'location.replace(url.href);';
if (!original.includes(finish)) throw new Error('Flow worker completion bridge changed; update the extension bridge before building.');
const flow = original.replace(finish, "window.postMessage({ source: 'quota-flow-observer', result: Object.fromEntries(url.searchParams) }, location.origin);")
  .replaceAll('Use in-app sign-in for quota sync', 'Sign in to Flow in Chrome')
  .replaceAll('Open Flow in the in-app sync window', 'Open Flow in Chrome')
  .replaceAll('app sync session', 'Chrome session');
await writeFile(path.join(outDir, 'flow-main.js'), `(() => { const __quota_config = ${JSON.stringify({ provider: 'google_flow', origin: 'https://flow.google.com', endpoint: '/__quota/flow-credits', nonce: 'chrome-flow' })};\n${flow}\n})();\n`);
await copyFile(path.join(source, 'manifest.json'), path.join(outDir, 'manifest.json'));
await copyFile(path.join(root, 'src-tauri/icons/icon.png'), path.join(outDir, 'icon.png'));
await copyFile(path.join(source, 'README.md'), path.join(outDir, 'README.md'));
await copyFile(path.join(root, 'LICENSE'), path.join(outDir, 'LICENSE'));
await copyFile(path.join(root, 'CREDITS.md'), path.join(outDir, 'CREDITS.md'));
console.log(`Chrome extension built: ${outDir}`);
