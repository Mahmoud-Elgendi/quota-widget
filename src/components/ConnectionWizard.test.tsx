import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConnectionWizard } from './ConnectionWizard';

vi.mock('../native', () => ({ native: false, command: vi.fn() }));

describe('provider connection in browser preview', () => {
  it('offers an active desktop setup action rather than an unavailable sign-in button', () => {
    const markup = renderToStaticMarkup(<ConnectionWizard initialProvider="claude" onFinish={() => {}}/>);
    expect(markup).toContain('Open desktop setup');
    const action = markup.match(/<button[^>]*>Open desktop setup[\s\S]*?<\/button>/)?.[0];
    expect(action).toBeDefined();
    expect(action).not.toContain('disabled');
    expect(markup).not.toMatch(/<button[^>]*disabled[^>]*>Sign in to Claude/);
  });
});
