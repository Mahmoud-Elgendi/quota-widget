import type { ProviderId } from '../types/quota';
export function fixtures(now = Date.now()): Record<ProviderId, unknown> {
  const future = (hours: number) => new Date(now + hours * 3600_000).toISOString();
  return {
    claude: { five_hour: { utilization: 29, resets_at: future(4) }, seven_day: { utilization: 58, resets_at: future(144) } },
    chatgpt: { remaining: 0, limit: 100, reset_at: future(2) },
    cursor: { usage: { used: 42, limit: 500, resetAt: future(240) } },
    magnific: { credits: { remaining: 50, total: 200, resets_at: future(336) } },
    midjourney: { fast_time_remaining: 180, fast_time_total: 900, renewal_date: future(240) },
    elevenlabs: { character_count: 2773, character_limit: 200000, next_character_count_reset_unix: Math.floor((now + 600 * 3600_000) / 1000) },
    google_flow: { remainingCredits: 750, totalCredits: 1000, resetTime: future(240) },
  };
}
