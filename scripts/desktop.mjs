import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env };
const executable = process.platform === 'win32' ? 'cargo.exe' : 'cargo';
const cargoBin = join(process.env.CARGO_HOME || join(homedir(), '.cargo'), 'bin');
const pathKey = Object.keys(env).find(key => key.toLowerCase() === 'path') || 'PATH';
// An already-open PowerShell or Codex process may retain its pre-install PATH.
if (existsSync(join(cargoBin, executable))) env[pathKey] = `${cargoBin}${delimiter}${env[pathKey] || ''}`;
const check = spawnSync(executable, ['--version'], { env, encoding: 'utf8', windowsHide: true });
if (check.error || check.status !== 0) {
  console.error('Quota desktop needs Rust and Cargo. Install Rust using rustup, then retry.\nWindows also requires Microsoft C++ Build Tools and the Windows SDK. See SETUP.md.');
  process.exit(1);
}
console.log(check.stdout.trim());
if (!process.argv.includes('--check')) {
  const child = spawn(process.execPath, [join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js'), 'dev', ...process.argv.slice(2)], { cwd: root, env, stdio: 'inherit', windowsHide: true });
  child.on('error', error => { console.error(`Could not start the desktop app: ${error.message}`); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
}
