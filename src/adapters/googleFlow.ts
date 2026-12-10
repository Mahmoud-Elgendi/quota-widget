import { iso, number, object, quota, type Adapter } from './shared';
export default {
  id: 'google_flow', name: 'Google Flow', mark: '≋', target: 'https://flow.google.com/', endpoint: '/__quota/flow-credits',
  note: 'Automatically reads the credit balance loaded by flow.google.com using your app sync session. A plan total or reset date is shown only when reported; daily image quotas are separate. Browser sign-in alone does not create an app sync session.',
  parse(data) {
    const d = object(data);
    const remaining = number(d.remainingCredits);
    if (d.totalCredits != null) return [quota('credits', 'AI credits', remaining, d.totalCredits, 'credits', d.resetTime)];
    return [{ id: 'credits', label: 'AI credits', remaining, total: 0, unit: 'credits', resetsAt: iso(d.resetTime), fallbackSubtext: 'Credit balance · plan total not reported' }];
  },
} satisfies Adapter;
