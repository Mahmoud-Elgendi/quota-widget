import { object, quota, type Adapter } from './shared';
export default {
  id: 'magnific', name: 'Magnific', mark: '✧', target: 'https://magnific.ai', endpoint: '',
  note: 'Set the authenticated credit JSON endpoint, or maintain credits manually. The built-in parser accepts credits.remaining and credits.total.',
  parse(data) { const d = object(data); const c = object(d.credits); return [quota('credits', 'Credits', c.remaining, c.total, 'credits', c.resets_at)]; },
} satisfies Adapter;
