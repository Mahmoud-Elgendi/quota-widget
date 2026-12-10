import { object, quota, type Adapter } from './shared';
export default {
  id: 'midjourney', name: 'Midjourney', mark: '△', target: 'https://www.midjourney.com', endpoint: '',
  note: 'Set an authenticated JSON endpoint. The built-in parser expects fast_time_remaining and fast_time_total, in minutes.',
  parse(data) { const d = object(data); return [quota('fast', 'Fast minutes', d.fast_time_remaining, d.fast_time_total, 'count', d.renewal_date)]; },
} satisfies Adapter;
