import { describe, expect, it } from 'vitest';
import { adapters } from './index';
import { mapped, normalized } from './shared';
import { fixtures } from '../fixtures/samples';

describe('provider normalization', () => {
  const samples = fixtures(Date.UTC(2026, 11, 10));
  for (const adapter of adapters) {
    it(`${adapter.id} normalizes its documented fixture`, () => {
      const result = normalized(adapter, samples[adapter.id]);
      expect(result.id).toBe(adapter.id);
      expect(result.status).toBe('connected');
      expect(result.windows.length).toBeGreaterThan(0);
      expect(result.windows.length).toBeLessThanOrEqual(2);
      for (const w of result.windows) { expect(w.remaining).toBeGreaterThanOrEqual(0); expect(w.remaining).toBeLessThanOrEqual(w.total); expect(w.resetsAt).toMatch(/^202/); }
    });
    it(`${adapter.id} rejects missing and changed data rather than inventing quota`, () => {
      expect(() => normalized(adapter, {})).toThrow();
      expect(() => normalized(adapter, null)).toThrow();
      expect(() => normalized(adapter, { error: 'expired' })).toThrow();
    });
  }
  it('converts Claude utilization into remaining quota', () => { expect(normalized(adapters[0], samples.claude).windows.map(w => w.remaining)).toEqual([71, 42]); });
  it('converts ElevenLabs character count and epoch reset timestamp', () => {
    const w = normalized(adapters[5], samples.elevenlabs).windows[0];
    expect(w.remaining).toBe(197227); expect(w.total).toBe(200000); expect(w.unit).toBe('credits');
    expect(Date.parse(w.resetsAt!)).toBeGreaterThan(Date.UTC(2026, 11, 10));
  });
  it('clamps overages to zero and rejects invalid or zero limits', () => {
    expect(normalized(adapters[5], { character_count: 201, character_limit: 200 }).windows[0].remaining).toBe(0);
    for (const total of [0, -1, NaN, '200', null]) expect(() => normalized(adapters[5], { character_count: 2, character_limit: total })).toThrow();
  });
  it('supports nested and array-index field overrides without changing an adapter', () => {
    const result = mapped({ usage: [{ used: 25, cap: 100, reset: 1800000000 }] }, [{ label: 'Weekly', remainingPath: 'usage.0.used', totalPath: 'usage.0.cap', resetPath: 'usage.0.reset', unit: 'percent', usedInstead: true }]);
    expect(result[0].remaining).toBe(75); expect(result[0].resetsAt).toBe(new Date(1800000000 * 1000).toISOString());
  });
  it('rejects more than two custom windows', () => { expect(() => mapped({}, new Array(3).fill({}))).toThrow(); });
});
