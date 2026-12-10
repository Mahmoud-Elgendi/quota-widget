import { object, used, type Adapter } from './shared';
export default {
  id: 'elevenlabs', name: 'ElevenLabs', mark: 'Ⅱ', target: 'https://elevenlabs.io', endpoint: 'https://api.elevenlabs.io/v1/user/subscription',
  note: 'Official subscription API. Your API key is kept in the operating system credential vault.',
  parse(data) { const d = object(data); return [used('characters', 'Credits', d.character_count, d.character_limit, 'credits', d.next_character_count_reset_unix)]; },
} satisfies Adapter;
