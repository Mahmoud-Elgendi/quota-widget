import { beforeEach, describe, expect, it, vi } from 'vitest';
import { beginProviderLogin } from './providerLogin';
import { command } from '../native';

vi.mock('../native', () => ({ command: vi.fn().mockResolvedValue(undefined) }));

describe('provider login destination', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(command).mockResolvedValue({ paired: true, providers: ['claude', 'chatgpt', 'cursor', 'magnific', 'midjourney', 'google_flow'] });
  });
  it.each(['claude', 'chatgpt', 'cursor', 'magnific', 'midjourney', 'google_flow'] as const)('does not offer browser authentication for %s without a browser sync transport', async id => {
    vi.mocked(command).mockResolvedValueOnce({ paired: false });
    await expect(beginProviderLogin(id, 'https://example.invalid')).rejects.toThrow(/companion/i);
    expect(command).not.toHaveBeenCalledWith('connect_provider', expect.anything());
  });
  it('uses the OS default browser by default, with a registered provider ID only', async () => {
    await beginProviderLogin('claude', 'https://claude.ai');
    expect(command).toHaveBeenCalledWith('connect_provider', { id: 'claude' });
    expect(command).not.toHaveBeenCalledWith('connect_provider_in_app', expect.anything());
  });
  it('opens a persistent app session only when explicitly selected', async () => {
    await beginProviderLogin('chatgpt', 'https://chatgpt.com', 'app');
    expect(command).toHaveBeenCalledWith('connect_provider_in_app', { id: 'chatgpt', target: 'https://chatgpt.com' });
  });
  it('does not use another provider’s grant as proof of browser access', async () => {
    vi.mocked(command).mockResolvedValueOnce({ paired: true, providers: ['claude'] });
    await expect(beginProviderLogin('google_flow', 'https://flow.google.com')).rejects.toThrow(/companion/);
    expect(command).toHaveBeenCalledTimes(1);
  });
  it('keeps ElevenLabs on the API-key flow without requiring a companion', async () => {
    await beginProviderLogin('elevenlabs', 'https://elevenlabs.io');
    expect(command).toHaveBeenCalledExactlyOnceWith('connect_provider', { id: 'elevenlabs' });
  });
  it('does not mark the provider connected or overwrite quotas merely by opening a browser', async () => {
    await beginProviderLogin('cursor', 'https://cursor.com/dashboard');
    expect(command).toHaveBeenCalledTimes(2);
    expect(command).toHaveBeenCalledWith('connect_provider', { id: 'cursor' });
  });
});
