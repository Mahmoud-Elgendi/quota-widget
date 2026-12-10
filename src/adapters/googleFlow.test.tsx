import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import googleFlow from './googleFlow';
import { defaults, withCurrentDefaults } from './index';
import { normalized } from './shared';
import { ProviderCard } from '../components/ProviderCard';

describe('Google Flow credit connection', () => {
  it('provides automatic discovery on the current Flow host', () => {
    expect(googleFlow.target).toBe('https://flow.google.com/');
    expect(googleFlow.endpoint).toBe('/__quota/flow-credits');
  });
  it('shows a reported balance without inventing a subscription total or reset date', () => {
    const q = normalized(googleFlow, { remainingCredits: 50 });
    expect(q.windows[0]).toMatchObject({ remaining: 50, total: 0, unit: 'credits' });
    expect(q.windows[0].resetsAt).toBeUndefined();
    const markup = renderToStaticMarkup(<ProviderCard quota={q} now={Date.now()} reconnect={() => {}}/>);
    expect(markup).not.toContain('role="progressbar"');
  });
  it('accepts a verified zero balance but rejects missing or malformed data', () => {
    expect(normalized(googleFlow, { remainingCredits: 0 }).windows[0].remaining).toBe(0);
    for (const data of [{}, { remainingCredits: null }, { remainingCredits: -1 }, { remainingCredits: '50' }]) expect(() => normalized(googleFlow, data)).toThrow();
  });
  it('upgrades old empty endpoints without losing manual values or renewal metadata', () => {
    const saved = defaults(); saved.providers.google_flow.endpoint = '';
    saved.providers.google_flow.renewsAt = '2027-01-01T12:00:00Z';
    expect(withCurrentDefaults(saved).providers.google_flow.endpoint).toBe('/__quota/flow-credits');
    expect(withCurrentDefaults(saved).providers.google_flow.renewsAt).toBe(saved.providers.google_flow.renewsAt);
  });
});
