import { describe, expect, it } from 'vitest';
import { claudeUsageEndpoint, claudeWorkspaces } from './claude';

describe('Claude workspace picker', () => {
  it('shows chat subscriptions and excludes the developer API organization', () => {
    expect(claudeWorkspaces([{ uuid: 'api', name: 'API', capabilities: ['api'] }, { uuid: 'chat', name: 'My subscription', capabilities: ['claude_max', 'chat'] }])).toEqual([{ id: 'chat', name: 'My subscription' }]);
  });
  it('leaves multiple personal/team workspaces available for an explicit choice', () => {
    const choices = [{ uuid: 'personal', name: 'Personal', capabilities: ['chat'] }, { uuid: 'team', name: 'Team', capabilities: ['chat'] }];
    expect(claudeWorkspaces({ data: choices }).map(o => o.name)).toEqual(['Personal', 'Team']);
  });
  it('rejects malformed responses and API-only accounts without making up a subscription', () => {
    expect(() => claudeWorkspaces({ changed: true })).toThrow('unfamiliar workspace list');
    expect(() => claudeWorkspaces([{ uuid: 'api', capabilities: ['api'] }])).toThrow('No Claude chat workspace');
  });
  it('supports legacy organization lists, removes duplicates, and handles missing names', () => {
    expect(claudeWorkspaces({ organizations: [{ uuid: 'legacy' }, { uuid: 'legacy' }, { name: 'Invalid' }] })).toEqual([{ id: 'legacy', name: 'Claude workspace' }]);
  });
  it('builds a scoped endpoint with an encoded workspace ID and supports automatic mode', () => {
    expect(claudeUsageEndpoint('personal')).toBe('/api/organizations/personal/usage');
    expect(claudeUsageEndpoint('a/b')).toBe('/api/organizations/a%2Fb/usage');
    expect(claudeUsageEndpoint('')).toContain('{organization_id}');
  });
});
