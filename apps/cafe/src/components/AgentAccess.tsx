import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Check, Copy } from 'lucide-react';
import { api } from '../services/api';
import { useT } from '../i18n';
import { toast } from '../chth-kit/shell.js';

interface Grant {
  id: string; label: string; access: 'read' | 'write'; tokenHint: string;
  createdAt: string; expiresAt: string; lastUsedAt: string | null; expired: boolean;
}
interface AgentState { enabled: boolean; signedIn: boolean; endpoint?: string; grants?: Grant[] }
type Created = Grant & { token: string; endpoint: string };

const slug = (name: string) => name.normalize('NFKD').replace(/[^\x00-\x7F]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'cafe';
const day = (iso: string) => new Date(iso).toLocaleDateString();

/** Customers let their own AI agents (Cursor and other MCP clients) read their café account, and place orders if they allow it. */
export function AgentAccess({ cafeName }: { cafeName: string }) {
  const t = useT();
  const [state, setState] = useState<AgentState | null>(null);
  const [label, setLabel] = useState('');
  const [access, setAccess] = useState<'read' | 'write'>('read');
  const [days, setDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);

  const load = useCallback(async () => {
    try { setState((await api<{ data: AgentState }>('/api/public/me/mcp')).data); } catch { setState(null); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (!state?.enabled || !state.signedIn) return null;

  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success(t('Copied.')); } catch { toast.danger(t('Copy didn’t work. Select the text and copy it.')); }
  };
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await api<{ data: Created }>('/api/public/me/mcp', { label: label.trim(), access, expiresInDays: days });
      setCreated(data);
      setLabel('');
      await load();
    } catch (error) {
      toast.danger(t(error instanceof Error ? error.message : 'The access token could not be made. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (grant: Grant) => {
    setBusy(true);
    try {
      await api(`/api/public/me/mcp/${encodeURIComponent(grant.id)}/revoke`, {});
      if (created?.id === grant.id) setCreated(null);
      toast.success(t('Access removed.'));
      await load();
    } catch (error) {
      toast.danger(t(error instanceof Error ? error.message : 'The access could not be removed. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const config = created ? JSON.stringify({ mcpServers: { [`${slug(cafeName)}-cafe`]: { url: created.endpoint, headers: { Authorization: `Bearer ${created.token}` } } } }, null, 2) : '';

  return <section className="pm-acct-agents" aria-label={t('AI agents')}>
    <h3><Bot size={16} aria-hidden="true" />{t('AI agents')}</h3>
    <p className="pm-acct-fine">{t('Let an AI agent you run, such as Cursor, see the menu and your orders here. If you allow it, it can also place orders for you. Remove access at any time.')}</p>

    {created && <div className="pm-agent-new" role="status">
      <p><b>{t('Copy your access token now.')}</b> {t('It is shown only once.')}</p>
      <label className="pm-agent-field"><span>{t('Access token')}</span>
        <span className="pm-agent-copy"><input readOnly value={created.token} onFocus={event => event.currentTarget.select()} dir="ltr" />
          <button type="button" className="pm-chip" onClick={() => copy(created.token)} aria-label={t('Copy access token')}><Copy size={15} aria-hidden="true" /></button></span>
      </label>
      <label className="pm-agent-field"><span>{t('Cursor setup (.cursor/mcp.json)')}</span>
        <textarea readOnly rows={9} value={config} onFocus={event => event.currentTarget.select()} dir="ltr" />
      </label>
      <div className="pm-agent-actions">
        <button type="button" className="pm-chip" onClick={() => copy(config)}><Copy size={15} aria-hidden="true" />{t('Copy setup')}</button>
        <button type="button" className="pm-chip" onClick={() => setCreated(null)}><Check size={15} aria-hidden="true" />{t('Done')}</button>
      </div>
    </div>}

    {!!state.grants?.length && <ul className="pm-agent-list">
      {state.grants.map(grant => <li key={grant.id}>
        <span><b>{grant.label}</b> <bdi>{grant.tokenHint}</bdi>
          <small>{grant.access === 'write' ? t('Can place orders') : t('Read only')} · {grant.expired ? t('Expired {date}', { date: day(grant.expiresAt) }) : t('Expires {date}', { date: day(grant.expiresAt) })} · {grant.lastUsedAt ? t('Last used {date}', { date: day(grant.lastUsedAt) }) : t('Never used')}</small>
        </span>
        <button type="button" className="pm-link-button" disabled={busy} onClick={() => revoke(grant)}>{t('Remove')}</button>
      </li>)}
    </ul>}

    <form className="pm-agent-form" onSubmit={create}>
      <label className="pm-agent-field"><span>{t('Name')}</span>
        <input value={label} maxLength={60} placeholder={t('My Cursor')} onChange={event => setLabel(event.target.value)} />
      </label>
      <label className="pm-agent-field"><span>{t('Access')}</span>
        <select value={access} onChange={event => setAccess(event.target.value as 'read' | 'write')}>
          <option value="read">{t('Read only')}</option>
          <option value="write">{t('Read and place orders')}</option>
        </select>
      </label>
      <label className="pm-agent-field"><span>{t('Lasts')}</span>
        <select value={days} onChange={event => setDays(Number(event.target.value))}>
          <option value={30}>{t('30 days')}</option>
          <option value={90}>{t('90 days')}</option>
          <option value={365}>{t('1 year')}</option>
        </select>
      </label>
      <button type="submit" className="pm-chip" disabled={busy}>{t('Create access token')}</button>
    </form>
    <p className="pm-acct-fine">{t('Connect at {url}. Orders are paid at the café, and only staff can change or cancel them.', { url: state.endpoint || '/mcp' })}</p>
  </section>;
}
