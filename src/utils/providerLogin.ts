import { command } from '../native';
import type { ProviderId } from '../types/quota';

export type LoginMethod = 'browser' | 'app';
export function beginProviderLogin(id: ProviderId, target: string, method: LoginMethod = 'browser') {
  return method === 'app'
    ? command('connect_provider_in_app', { id, target })
    : command('connect_provider', { id });
}
