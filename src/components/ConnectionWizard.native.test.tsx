import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConnectionWizard } from './ConnectionWizard';

vi.mock('../native', () => ({ native: true, command: vi.fn().mockResolvedValue(undefined) }));

describe('native provider sign-in choices', () => {
  it('explains the default browser action and keeps app sync sign-in explicit', () => {
    const markup = renderToStaticMarkup(<ConnectionWizard initialProvider="claude" onFinish={() => {}}/>);
    expect(markup).toContain('Sign in using your default browser');
    expect(markup).toContain('Use in-app sign-in for quota sync');
    expect(markup).toContain('Browser cookies stay in your browser.');
    expect(markup).toContain('Connect Edge / Chrome companion');
    expect(markup).toContain('Browser sign-in requires the Quota companion');
    const signin = markup.match(/<button[^>]*>Sign in to Claude[\s\S]*?<\/button>/)?.[0];
    expect(signin).toContain('disabled');
    expect(markup).not.toContain('A dedicated sign-in window opens inside Quota');
  });
});
