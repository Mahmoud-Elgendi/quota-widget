import { object, used, type Adapter } from './shared';
export interface ClaudeWorkspace { id: string; name: string }
export function claudeWorkspaces(data: unknown): ClaudeWorkspace[] {
  const payload = Array.isArray(data) ? data : object(data).organizations ?? object(data).data;
  if (!Array.isArray(payload)) throw new Error('Claude returned an unfamiliar workspace list. Reconnect and try again.');
  const valid = payload.filter((org): org is Record<string, unknown> => !!org && typeof org === 'object' && typeof org.uuid === 'string' && org.uuid.length > 0);
  const chat = valid.filter(org => Array.isArray(org.capabilities) && org.capabilities.includes('chat'));
  const eligible = chat.length ? chat : valid.filter(org => !Array.isArray(org.capabilities));
  const choices = eligible.map(org => ({ id: String(org.uuid), name: typeof org.name === 'string' && org.name.trim() ? org.name : 'Claude workspace' }));
  if (!choices.length) throw new Error('No Claude chat workspace was found. Check that this is your subscription account.');
  return [...new Map(choices.map(org => [org.id, org])).values()];
}
export function claudeUsageEndpoint(id: string) {
  if (!id.trim()) return '/api/organizations/{organization_id}/usage';
  return `/api/organizations/${encodeURIComponent(id)}/usage`;
}
export default {
  id: 'claude', name: 'Claude', mark: '✳', target: 'https://claude.ai', endpoint: '/api/organizations/{organization_id}/usage',
  note: 'Automatically finds your Claude chat workspace and ignores API-only organizations. Use Find workspaces to choose a personal or team subscription when needed.',
  parse(data) {
    const d = object(data);
    return [['five_hour', '5 hours'], ['seven_day', 'Weekly']].flatMap(([id, label]) => {
      if (d[id] == null) return [];
      const w = object(d[id]); return [used(id, label, w.utilization, 100, 'percent', w.resets_at)];
    });
  },
} satisfies Adapter;
