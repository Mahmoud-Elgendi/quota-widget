import { object, used, type Adapter } from './shared';
export default {
  id: 'cursor', name: 'Cursor', mark: '↗', target: 'https://cursor.com/dashboard', endpoint: '',
  note: 'Uses an isolated web session, never an encrypted local access token. Set the usage JSON endpoint and confirm its field mapping.',
  parse(data) { const d = object(data); const u = object(d.usage); return [used('monthly', 'Monthly', u.used, u.limit, 'credits', u.resetAt)]; },
} satisfies Adapter;
