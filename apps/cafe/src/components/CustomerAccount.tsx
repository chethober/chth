import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, LogOut, Send, User } from 'lucide-react';
import { api } from '../services/api';
import { useLocale, useT, type Locale } from '../i18n';
import { AUTH_BOT_USERNAME, AUTH_STRINGS, notifyRows } from '../chth-kit/auth.js';
import { translator } from '../chth-kit/locales.js';
import { toast } from '../chth-kit/shell.js';
import { Modal } from './Modal';
import { AgentAccess } from './AgentAccess';

export interface CustomerAccount {
  enabled: boolean;
  signedIn: boolean;
  name?: string;
  avatar?: string | null;
  hasPhone?: boolean;
  telegramLinked?: boolean;
  notify?: { transactional: boolean; promo: boolean; pending: boolean };
  club?: { stamps: number; points: number } | null;
  orders?: { id: string; number: string; status: string; total: number; createdAt: string }[];
}

type NotifyResult = { status: 'ok'; transactional: boolean; promo: boolean } | { status: 'reauth' } | { status: 'needs_telegram'; url: string };

const WANT_KEY = 'chth_notify_want';
const LOGIN_ERRORS: Record<string, string> = {
  failed: 'Sign-in didn’t work. Please try again.',
  expired: 'Your sign-in expired. Please try again.',
  unavailable: 'Sign-in is unavailable right now.'
};

/** The CHTH kit's own words for sign-in, in the visitor's language. */
export function useKit() {
  const locale = useLocale();
  const kit = translator(AUTH_STRINGS, locale) as (key: string, vars?: Record<string, string | number>) => string;
  return (key: string, vars?: Record<string, string | number>) => kit(key, { bot: AUTH_BOT_USERNAME, ...vars });
}

export const signInUrl = (locale: Locale) => {
  const here = new URL(window.location.href);
  here.searchParams.delete('login');
  return `/api/auth/chth/start?return=${encodeURIComponent(`${here.pathname}${here.search}`)}&lang=${locale}`;
};

/** Who is signed in with CHTH ID, read from the Worker (the session lives in an HttpOnly cookie). */
export function useCustomerAccount() {
  const t = useT();
  const [account, setAccount] = useState<CustomerAccount | null>(null);
  const refresh = useCallback(async () => {
    try {
      const { data } = await api<{ data: CustomerAccount }>('/api/public/me');
      setAccount(data);
      return data;
    } catch {
      setAccount(current => current ?? { enabled: false, signedIn: false });
      return null;
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('login');
    if (!code) return;
    params.delete('login');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    if (LOGIN_ERRORS[code]) toast.danger(t(LOGIN_ERRORS[code]));
  }, [t]);
  return { account, refresh };
}

export function AccountButton({ account, onOpen }: { account: CustomerAccount | null; onOpen: () => void }) {
  const locale = useLocale();
  const kit = useKit();
  const [broken, setBroken] = useState(false);
  if (!account?.enabled) return null;
  if (!account.signedIn) {
    return <a className="pm-account" href={signInUrl(locale)} aria-label={kit('signIn')} title={kit('signIn')}><User size={19} aria-hidden="true" /></a>;
  }
  const initial = Array.from(account.name || '?')[0]?.toUpperCase();
  return <button type="button" className="pm-account is-in" onClick={onOpen} aria-haspopup="dialog" aria-label={kit('accountTitle')} title={account.name}>
    {account.avatar && !broken
      ? <img src={account.avatar} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      : <span aria-hidden="true">{initial}</span>}
  </button>;
}

/** Turns the two Telegram switches on or off. Resolves to what the account should show next. */
export function useTelegramUpdates(account: CustomerAccount | null, refresh: () => Promise<CustomerAccount | null>) {
  const locale = useLocale();
  const t = useT();
  const kit = useKit();
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval>>();
  const stop = () => { clearInterval(timer.current); setWaiting(false); };
  useEffect(() => () => clearInterval(timer.current), []);

  const poll = useCallback(() => {
    clearInterval(timer.current);
    setWaiting(true);
    const started = Date.now();
    timer.current = setInterval(async () => {
      try {
        const { data } = await api<{ data: { status: string } }>('/api/public/me/notify/poll');
        if (data.status === 'pending' && Date.now() - started < 10 * 60 * 1000) return;
        stop();
        if (data.status === 'ok') { toast.success(t('Telegram updates are on.')); await refresh(); }
      } catch { /* keep trying until the window closes */ }
    }, 2500);
  }, [refresh, t]);

  const save = useCallback(async (next: { transactional: boolean; promo: boolean }, label?: string, on?: boolean) => {
    setBusy(true);
    try {
      const { data } = await api<{ data: NotifyResult }>('/api/public/me/notify', { allowTransactional: next.transactional, allowPromos: next.promo });
      if (data.status === 'reauth') {
        try { sessionStorage.setItem(WANT_KEY, JSON.stringify(next)); } catch { /* the switch just stays where it was */ }
        window.location.href = signInUrl(locale);
        return;
      }
      if (data.status === 'needs_telegram') {
        window.open(data.url, '_blank', 'noopener');
        poll();
        return;
      }
      await refresh();
      if (label) toast.success(kit(on ? 'toastOn' : 'toastOff', { label }));
    } catch (error) {
      toast.danger(t(error instanceof Error ? error.message : 'Telegram updates are unavailable right now. Try again in a moment.'));
    } finally {
      setBusy(false);
    }
  }, [kit, locale, poll, refresh, t]);

  // A switch the customer flipped before signing in again is applied once they are back.
  useEffect(() => {
    if (!account?.signedIn) return;
    let want: { transactional: boolean; promo: boolean } | null = null;
    try { want = JSON.parse(sessionStorage.getItem(WANT_KEY) || 'null'); sessionStorage.removeItem(WANT_KEY); } catch { /* none */ }
    if (want) void save(want);
  }, [account?.signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  return { busy, waiting, save, cancelWaiting: stop };
}

export function AccountDialog({ account, refresh, open, onClose, cafeName }: {
  account: CustomerAccount; refresh: () => Promise<CustomerAccount | null>; open: boolean; onClose: () => void; cafeName: string;
}) {
  const locale = useLocale();
  const t = useT();
  const kit = useKit();
  const updates = useTelegramUpdates(account, refresh);
  const rows = notifyRows('cafe', locale, cafeName);
  const notify = account.notify ?? { transactional: false, promo: false, pending: false };
  const values: Record<string, boolean> = { allow_transactional: notify.transactional, allow_promos: notify.promo };
  const status: Record<string, string> = { pending: 'Received', preparing: 'Preparing', ready: 'Ready', completed: 'Collected', cancelled: 'Cancelled' };

  const flip = (name: string, label: string, checked: boolean) => {
    const next = { transactional: values.allow_transactional, promo: values.allow_promos };
    if (name === 'allow_transactional') next.transactional = checked; else next.promo = checked;
    void updates.save(next, label, checked);
  };
  const signOut = async () => {
    try { await api('/api/auth/chth/logout', {}); } catch { /* the cookie is cleared on the next visit at the latest */ }
    onClose();
    await refresh();
  };

  return <Modal isOpen={open} onClose={onClose} title={kit('accountTitle')}>
    <div className="pm-acct">
      <p className="pm-acct-who">{kit('accountSub', { name: account.name || '' })}</p>
      {account.club && <section className="pm-acct-club" aria-label={t('Club balance')}>
        <h3><Award size={16} aria-hidden="true" />{t('Club balance')}</h3>
        <dl><div><dt>{t('Stamps')}</dt><dd>{account.club.stamps}</dd></div><div><dt>{t('Points')}</dt><dd>{account.club.points}</dd></div></dl>
      </section>}
      <section className="pm-acct-updates" aria-label={kit('notifyTitle')}>
        <h3><Send size={16} aria-hidden="true" />{account.telegramLinked ? kit('notifyTitle') : kit('unlinkTitle')}</h3>
        <p className="pm-acct-fine">{account.telegramLinked ? kit('notifyDetail', { bot: AUTH_BOT_USERNAME }) : kit('unlinkSub')}</p>
        {rows.map(row => <label key={row.name} className="pm-switch">
          <input type="checkbox" role="switch" checked={values[row.name]} disabled={updates.busy} onChange={event => flip(row.name, row.label, event.target.checked)} />
          <span className="pm-switch-track" aria-hidden="true" />
          <span className="pm-switch-text"><b>{row.label}</b>{row.hint && <small>{row.hint}</small>}</span>
        </label>)}
        {updates.waiting && <p className="pm-acct-waiting" role="status">
          {kit('approveSub', { bot: AUTH_BOT_USERNAME })} <button type="button" className="pm-link-button" onClick={updates.cancelWaiting}>{kit('cancel')}</button>
        </p>}
        <p className="pm-acct-fine">{kit('noNotify')}</p>
      </section>
      {!!account.orders?.length && <section className="pm-acct-orders" aria-label={t('Recent orders')}>
        <h3>{t('Recent orders')}</h3>
        <ul>{account.orders.map(order => <li key={order.id}><bdi>{order.number}</bdi><span data-status={order.status}>{t(status[order.status] || 'Received')}</span></li>)}</ul>
      </section>}
      <AgentAccess cafeName={cafeName} />
      <button type="button" className="pm-chip pm-acct-out" onClick={signOut}><LogOut size={15} aria-hidden="true" />{kit('signOut')}</button>
    </div>
  </Modal>;
}
