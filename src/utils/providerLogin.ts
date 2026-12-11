import { command } from '../native';
import type { ProviderId } from '../types/quota';

export type LoginMethod = 'browser' | 'app';
export interface BrowserConnection { ready: boolean; paired: boolean; providers?: string[]; online: boolean; error?: string }
export async function beginProviderLogin(id: ProviderId, target: string, method: LoginMethod = 'browser') {
  if (method === 'browser' && id !== 'elevenlabs') {
    const connection = await command<BrowserConnection>('browser_connection');
    if (!connection?.paired || !connection.providers?.includes(id)) throw new Error(connection?.error ?? 'Connect this provider through the Quota browser companion first, or use in-app sign-in.');
  }
  return method === 'app'
    ? command('connect_provider_in_app', { id, target })
    : command('connect_provider', { id });
}
