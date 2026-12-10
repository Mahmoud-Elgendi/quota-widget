import { beforeEach, describe, expect, it, vi } from 'vitest';
import { beginProviderLogin } from './providerLogin';
import { command } from '../native';

vi.mock('../native', () => ({ command: vi.fn().mockResolvedValue(undefined) }));

describe('provider login destination', () => {
  beforeEach(() => vi.clearAllMocks());
  it('uses the OS default browser by default, with a registered provider ID only', async () => {
    await beginProviderLogin('claude', 'https://claude.ai');
    expect(command).toHaveBeenCalledWith('connect_provider', { id: 'claude' });
    expect(command).not.toHaveBeenCalledWith('connect_provider_in_app', expect.anything());
  });
  it('opens a persistent app session only when explicitly selected', async () => {
    await beginProviderLogin('chatgpt', 'https://chatgpt.com', 'app');
    expect(command).toHaveBeenCalledWith('connect_provider_in_app', { id: 'chatgpt', target: 'https://chatgpt.com' });
  });
  it('does not mark the provider connected or overwrite quotas merely by opening a browser', async () => {
    await beginProviderLogin('cursor', 'https://cursor.com/dashboard');
    expect(command).toHaveBeenCalledTimes(1);
    expect(command).toHaveBeenCalledWith('connect_provider', { id: 'cursor' });
  });
});
