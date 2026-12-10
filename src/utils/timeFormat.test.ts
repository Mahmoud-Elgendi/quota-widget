import { describe, expect, it } from 'vitest';
import { countdown, expiring } from './timeFormat';
describe('local countdowns', () => {
  const now = Date.UTC(2026, 11, 10, 10);
  const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
  it('formats minutes, hours and days without network traffic', () => {
    expect(countdown(at(4), now)).toBe('Resets in 4 min');
    expect(countdown(at(240), now)).toBe('Resets in 4 hrs');
    expect(countdown(at(6 * 1440), now)).toBe('Resets in 6 days');
    expect(countdown(at(60), now)).toBe('Resets in 1 hr');
    expect(countdown(at(1440), now)).toBe('Resets in 1 day');
  });
  it('never assumes expired timestamps mean quota became available', () => { expect(countdown(at(-1), now)).toBe('Reset due · sync to check'); });
  it('handles missing and malformed dates', () => { expect(countdown(undefined, now, 'Resets daily')).toBe('Resets daily'); expect(countdown('invalid', now)).toBe('No reset scheduled'); });
  it('uses an inclusive 48 hour expiry boundary and excludes past dates', () => { expect(expiring(at(48 * 60), now)).toBe(true); expect(expiring(at(48 * 60 + 1), now)).toBe(false); expect(expiring(at(-1), now)).toBe(false); expect(expiring('invalid', now)).toBe(false); });
});
