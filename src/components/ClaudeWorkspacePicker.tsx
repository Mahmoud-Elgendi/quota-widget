import { useState } from 'react';
import { claudeUsageEndpoint, claudeWorkspaces, type ClaudeWorkspace } from '../adapters/claude';
import { command, native } from '../native';
import { Icon } from './Icons';

export function ClaudeWorkspacePicker({ endpoint, onChange, disabled }: { endpoint: string; onChange: (endpoint: string) => void; disabled?: boolean }) {
  const [choices, setChoices] = useState<ClaudeWorkspace[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const match = endpoint.match(/\/organizations\/([^/]+)\/usage/);
  let selected = '';
  try { selected = match && !/organization_id/i.test(match[1]) ? decodeURIComponent(match[1]) : ''; } catch { /* Keep malformed manual endpoints editable in Advanced. */ }
  async function discover() {
    setPending(true); setError(''); setMessage('');
    try {
      const data = await command('sync_provider', { id: 'claude', target: 'https://claude.ai', endpoint: '/api/organizations' });
      const list = claudeWorkspaces(data); setChoices(list);
      if (list.length === 1) { onChange(claudeUsageEndpoint(list[0].id)); setMessage('Your Claude subscription workspace was found. Verify quota access to continue.'); }
      else setMessage('Choose the workspace whose subscription you want to track.');
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setPending(false); }
  }
  return <section className="claude-workspaces" aria-label="Claude workspace">
    <div className="workspace-heading"><div><h3>Claude workspace</h3><p>{selected ? 'A specific workspace is selected.' : 'Automatically finds your subscription workspace.'}</p></div><button className="secondary" disabled={!native || disabled || pending} onClick={() => void discover()}><Icon name="sync" size={13}/>{pending ? 'Finding…' : 'Find workspaces'}</button></div>
    <p className="workspace-help">Uses your saved Claude sign-in. If the sign-in window is still open, close it first.</p>
    {choices.length > 0 && <label className="field">Subscription workspace<select value={selected} disabled={disabled || pending} onChange={e => { onChange(claudeUsageEndpoint(e.target.value)); setMessage('Workspace selected. Verify quota access, then save your changes.'); }}><option value="">Automatic selection</option>{selected && !choices.some(org => org.id === selected) && <option value={selected}>Previously selected workspace</option>}{choices.map((org, i) => <option key={org.id} value={org.id}>{org.name}{choices.filter(other => other.name === org.name).length > 1 ? ` (${i + 1})` : ''}</option>)}</select></label>}
    {error && <p className="inline-error" role="alert">{error}</p>}{message && <p className="feedback" role="status">{message}</p>}
  </section>;
}
