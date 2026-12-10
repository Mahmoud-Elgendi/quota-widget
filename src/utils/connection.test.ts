import { describe, expect, it } from 'vitest';
import { connectionConfig, manualWindow } from './connection';
import { previewQuotas } from '../fixtures/preview';
import type { ProviderConfig } from '../types/quota';

describe('connection setup data integrity', () => {
  it('does not interpret a blank remaining value as an exhausted subscription', () => {
    for (const empty of ['', '   ']) expect(() => manualWindow('Monthly', empty, '100', 'percent')).toThrow();
    expect(manualWindow('Monthly', '0', '100', 'percent').remaining).toBe(0);
  });
  it('rejects inconsistent and nonfinite quota inputs before saving', () => {
    for (const value of ['-1', '101', 'NaN', 'Infinity']) expect(() => manualWindow('Weekly', value, '100', 'percent')).toThrow();
    expect(() => manualWindow('Weekly', '10', '200', 'percent')).toThrow();
    expect(() => manualWindow(' ', '10', '100', 'percent')).toThrow();
    expect(() => manualWindow('Credits', '1', '0', 'credits')).toThrow();
  });
  it('retains exact credit counts instead of turning them into a percentage', () => {
    const window = manualWindow('Credits', '197227', '200000', 'credits');
    expect(window.remaining).toBe(197227); expect(window.total).toBe(200000); expect(window.fallbackSubtext).toBe('Updated manually');
  });
  it('reconnecting automatically removes manual overrides while preserving billing details', () => {
    const original: ProviderConfig = { enabled: false, endpoint: '/old', renewsAt: '2027-06-05T12:00:00Z', manualWindows: [manualWindow('Weekly', '10', '100', 'percent')], resetBank: { count: 1, expiresAt: '2026-12-11T12:00:00Z' } };
    const connected = connectionConfig(original, ' /new ');
    expect(connected.manualWindows).toBeUndefined(); expect(connected.endpoint).toBe('/new'); expect(connected.enabled).toBe(true);
    expect(connected.renewsAt).toBe(original.renewsAt); expect(connected.resetBank).toEqual(original.resetBank);
    expect(original.manualWindows).toHaveLength(1); expect(original.enabled).toBe(false);
  });
  it('manual setup explicitly stores the user quota with the manual marker', () => {
    const window = manualWindow('Daily', '50', '50', 'count');
    expect(connectionConfig({ enabled: false, endpoint: '' }, '', window).manualWindows).toEqual([window]);
  });
  it('preview data has all providers and never mutates another preview or real config', () => {
    const first = previewQuotas(Date.UTC(2026, 11, 10)); const second = previewQuotas(Date.UTC(2026, 11, 10));
    expect(first).toHaveLength(7); expect(first.slice(0, 4).map(q => q.id)).toEqual(['claude', 'chatgpt', 'magnific', 'google_flow']);
    first[0].windows[0].remaining = 0; expect(second[0].windows[0].remaining).toBe(71);
  });
});
