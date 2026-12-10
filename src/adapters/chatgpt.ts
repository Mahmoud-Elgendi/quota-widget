import { number, object, quota, used, type Adapter } from './shared';
function windowLabel(seconds: unknown, fallback: string): string {
  if (seconds === undefined || seconds === null) return fallback;
  const duration = number(seconds);
  if (duration === 604800) return 'Weekly';
  if (duration === 86400) return 'Daily';
  if (duration > 0 && duration % 3600 === 0) return `${duration / 3600} ${duration === 3600 ? 'hour' : 'hours'}`;
  if (duration > 0 && duration % 60 === 0) return `${duration / 60} min`;
  return fallback;
}
export default {
  id: 'chatgpt', name: 'ChatGPT', mark: '◎', target: 'https://chatgpt.com', endpoint: '/backend-api/wham/usage',
  note: 'Uses your saved ChatGPT sign-in to read the Codex allowance included with your subscription. These windows are labeled Codex; ordinary chat, image, and research limits are separate and are not inferred.',
  parse(data) {
    const d = object(data);
    if (d.rate_limit) {
      const limits = object(d.rate_limit);
      return [['primary_window', '5 hours'], ['secondary_window', 'Weekly']].flatMap(([id, fallback]) => {
        if (limits[id] == null) return [];
        const w = object(limits[id]);
        return [used(id, `Codex · ${windowLabel(w.limit_window_seconds, fallback)}`, w.used_percent, 100, 'percent', w.reset_at)];
      });
    }
    // Retain the explicit remaining/limit format for existing custom endpoints.
    return [quota('messages', 'Messages', d.remaining, d.limit, 'count', d.reset_at)];
  },
} satisfies Adapter;
