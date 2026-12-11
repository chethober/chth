import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Check, Copy } from 'lucide-react';
import { Button, Card, Field, Input, Notice, Select } from '../ui';
import { tr } from '../i18n';
import { toast } from '../chth-kit/shell.js';

interface Grant {
  id: string; label: string; access: 'read' | 'write'; tokenHint: string;
  createdAt: string; expiresAt: string; lastUsedAt: string | null; expired: boolean;
}
interface McpState { enabled: boolean; endpoint: string; grants: Grant[] }
type Created = Grant & { token: string; endpoint: string };

const slug = (name: string) => name.normalize('NFKD').replace(/[^\x00-\x7F]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'cafe';
const day = (iso: string) => new Date(iso).toLocaleDateString();

/** Admin → Settings → AI agents: create and revoke staff MCP access tokens. */
export function AdminMcpSettings({ cafeName }: { cafeName: string }) {
  const [state, setState] = useState<McpState | null>(null);
  const [label, setLabel] = useState('');
  const [access, setAccess] = useState<'read' | 'write'>('read');
  const [days, setDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/mcp');
      const body = await res.json() as { data?: McpState; message?: string };
      if (!res.ok || !body.data) throw new Error(body.message || tr('AI agents could not be loaded.'));
      setState(body.data);
      setError('');
    } catch (err) {
      setState(null);
      setError(err instanceof Error ? err.message : tr('AI agents could not be loaded.'));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success(tr('Copied.')); }
    catch { toast.danger(tr('Copy didn’t work. Select the text and copy it.')); }
  };

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/admin/mcp', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: label.trim(), access, expiresInDays: days })
      });
      const body = await res.json() as { data?: Created; message?: string };
      if (!res.ok || !body.data) throw new Error(body.message || tr('The access token could not be made. Please try again.'));
      setCreated(body.data);
      setLabel('');
      await load();
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : tr('The access token could not be made. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (grant: Grant) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/mcp/${encodeURIComponent(grant.id)}/revoke`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const body = await res.json() as { success?: boolean; message?: string };
      if (!res.ok || !body.success) throw new Error(body.message || tr('The access could not be removed. Please try again.'));
      if (created?.id === grant.id) setCreated(null);
      toast.success(tr('Access removed.'));
      await load();
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : tr('The access could not be removed. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const config = created
    ? JSON.stringify({ mcpServers: { [`${slug(cafeName)}-admin`]: { url: created.endpoint, headers: { Authorization: `Bearer ${created.token}` } } } }, null, 2)
    : '';

  return (
    <Card title={tr('AI agents')} description={tr('Connect Cursor or another MCP client to this café’s admin tools. Tokens never work on the public menu.')}>
      <div className="ws-form" style={{ gap: 16 }}>
        {error && <Notice tone="danger">{error}</Notice>}
        {state && !state.enabled && <Notice tone="neutral">{tr('AI agents are turned off for this café (CAFE_MCP=off).')}</Notice>}
        {state?.enabled && (
          <>
            <Field label={tr('Endpoint')}>
              {id => <Input id={id} readOnly className="mono" value={state.endpoint} dir="ltr" onFocus={e => e.currentTarget.select()} />}
            </Field>

            {created && (
              <div className="ws-mcp-new" role="status">
                <Notice tone="positive">{tr('Copy your access token now. It is shown only once.')}</Notice>
                <Field label={tr('Access token')}>
                  {id => (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Input id={id} readOnly className="mono" value={created.token} dir="ltr" onFocus={e => e.currentTarget.select()} />
                      <Button type="button" size="sm" icon={<Copy />} onClick={() => copy(created.token)} aria-label={tr('Copy access token')} />
                    </div>
                  )}
                </Field>
                <Field label={tr('Cursor setup (.cursor/mcp.json)')}>
                  {id => <textarea id={id} className="ws-mcp-config" readOnly rows={8} value={config} dir="ltr" onFocus={e => e.currentTarget.select()} />}
                </Field>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button type="button" size="sm" icon={<Copy />} onClick={() => copy(config)}>{tr('Copy setup')}</Button>
                  <Button type="button" size="sm" variant="ghost" icon={<Check />} onClick={() => setCreated(null)}>{tr('Done')}</Button>
                </div>
              </div>
            )}

            {!!state.grants.length && (
              <ul className="ws-mcp-list">
                {state.grants.map(grant => (
                  <li key={grant.id}>
                    <span>
                      <b>{grant.label}</b> <bdi className="mono">{grant.tokenHint}</bdi>
                      <small>
                        {grant.access === 'write' ? tr('Read and write') : tr('Read only')}
                        {' · '}
                        {grant.expired ? tr('Expired {date}', { date: day(grant.expiresAt) }) : tr('Expires {date}', { date: day(grant.expiresAt) })}
                        {' · '}
                        {grant.lastUsedAt ? tr('Last used {date}', { date: day(grant.lastUsedAt) }) : tr('Never used')}
                      </small>
                    </span>
                    <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => revoke(grant)}>{tr('Remove')}</Button>
                  </li>
                ))}
              </ul>
            )}

            <form className="ws-form" onSubmit={create}>
              <div className="ws-form-row cols-2">
                <Field label={tr('Name')}>{id => <Input id={id} value={label} maxLength={60} placeholder={tr('My Cursor')} onChange={e => setLabel(e.target.value)} />}</Field>
                <Field label={tr('Access')}>{id => (
                  <Select id={id} value={access} onChange={e => setAccess(e.target.value as 'read' | 'write')}>
                    <option value="read">{tr('Read only')}</option>
                    <option value="write">{tr('Read and write')}</option>
                  </Select>
                )}</Field>
                <Field label={tr('Lasts')}>{id => (
                  <Select id={id} value={days} onChange={e => setDays(Number(e.target.value))}>
                    <option value={30}>{tr('30 days')}</option>
                    <option value={90}>{tr('90 days')}</option>
                    <option value={365}>{tr('1 year')}</option>
                  </Select>
                )}</Field>
              </div>
              <Button type="submit" icon={<Bot />} loading={busy} disabled={busy}>{tr('Create access token')}</Button>
            </form>
          </>
        )}
      </div>
    </Card>
  );
}
