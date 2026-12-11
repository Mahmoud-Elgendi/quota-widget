import { provider, endpointFor } from './model';
import type { ProviderId } from '../src/types/quota';
export const BRIDGE = 'http://127.0.0.1:47831';
const KEY = 'quota-desktop-pairing-v1';
type Pairing = { token: string; profile?: string };
export type DesktopJob = { key: string; id: ProviderId; endpoint: string };
type FetchProvider = (id: ProviderId, endpoint: string) => Promise<unknown>;
let running = false;
export function validatedJob(raw: unknown): DesktopJob {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid desktop job.');
  const j = raw as DesktopJob; const id = provider(j.id);
  if (id === 'elevenlabs' || typeof j.key !== 'string' || !/^[a-f0-9-]{36}$/.test(j.key) || typeof j.endpoint !== 'string' || j.endpoint.length > 2048) throw new Error('Invalid desktop job.');
  return { key: j.key, id, endpoint: endpointFor(id, j.endpoint) };
}
function headers(token: string) { return { Authorization: `Bearer ${token}`, 'X-Quota-Client': chrome.runtime.id }; }
export async function pairDesktop(ticket: string, id: ProviderId) {
  if (!/^[a-f0-9]{32}$/.test(ticket) || id === 'elevenlabs') throw new Error('Reopen browser pairing from Quota desktop.');
  const previous = (await chrome.storage.local.get(KEY))[KEY] as Pairing | undefined;
  const profile = previous?.profile ?? crypto.randomUUID();
  const response = await fetch(`${BRIDGE}/pair`, { method: 'POST', headers: { ...headers(ticket), 'X-Quota-Profile': profile }, redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Pairing expired or was refused. Open a new connection from Quota desktop.');
  const result = await response.json();
  if (!/^[a-f0-9]{64}$/.test(result.token) || result.provider !== id) throw new Error('Unexpected desktop pairing response.');
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  await chrome.storage.local.set({ [KEY]: { token: result.token, profile } });
}
// A finite pump survives worker suspension: startup, messages and a 30s alarm
// resume it. Browser fetches stay in the signed-in profile and tabs are destroyed.
export async function pumpDesktop(fetchProvider: FetchProvider) {
  if (running) return;
  running = true;
  const active = new Set<Promise<void>>();
  try {
    const until = Date.now() + 240000;
    while (Date.now() < until) {
      const saved = (await chrome.storage.local.get(KEY))[KEY] as Pairing | undefined;
      if (!saved || !/^[a-f0-9]{64}$/.test(saved.token)) return;
      const response = await fetch(`${BRIDGE}/jobs`, { headers: headers(saved.token), redirect: 'error', signal: AbortSignal.timeout(22000) });
      if (!response.ok) return; // Keep pairing across a desktop restart; explicit re-pair rotates it.
      const body = await response.json(); if (!body.job) continue;
      const job = validatedJob(body.job);
      if (active.size >= 8) await Promise.race(active);
      const task = (async () => {
        let result: { data?: unknown; error?: string };
        try { result = { data: await fetchProvider(job.id, job.endpoint) }; }
        catch (e) { result = { error: e instanceof Error ? e.message.slice(0, 300) : 'Browser quota check failed.' }; }
        await fetch(`${BRIDGE}/result`, { method: 'POST', headers: { ...headers(saved.token), 'Content-Type': 'application/json' }, body: JSON.stringify({ key: job.key, ...result }), redirect: 'error', signal: AbortSignal.timeout(5000) });
      })().catch(() => {});
      active.add(task); void task.finally(() => active.delete(task));
    }
  } catch { /* Desktop closed, offline, or worker interrupted; next alarm retries. */ }
  finally { await Promise.allSettled(active); running = false; }
}
