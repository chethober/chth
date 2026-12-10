// CHTH hub: the private admin bot and the ingest endpoint every CHTH product reports to.
//   POST /ingest            signed events from bots and sites
//   POST /telegram/webhook  the admin bot (Telegram's secret token header required)
//   POST /setup             registers the webhook and command menu (Bearer SETUP_TOKEN)
//   POST /bots/ping         checks a bot over Telegram (Bearer SETUP_TOKEN); read-only commands only
//   GET  /health            liveness, no data

import { handleUpdate, setup } from './bot';
import { READ_ONLY, sendCommand } from './commands';
import { scheduled } from './cron';
import type { Env } from './env';
import { handleIngest } from './ingest';
import { safeEqual } from '../../kit/src/hub.js';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/ingest') return handleIngest(request, env, ctx);

    if (url.pathname === '/telegram/webhook' && request.method === 'POST') {
      const token = request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
      if (!env.TELEGRAM_WEBHOOK_SECRET || !safeEqual(token, env.TELEGRAM_WEBHOOK_SECRET)) return new Response('Forbidden', { status: 403 });
      const update = await request.json().catch(() => null);
      // Answer Telegram at once; slow screens (site pulls) finish in the background.
      if (update) ctx.waitUntil(handleUpdate(env, update).catch((e) => console.error('update failed', e)));
      return new Response('ok');
    }

    if (url.pathname === '/setup' && request.method === 'POST') {
      const auth = request.headers.get('Authorization') ?? '';
      if (!env.SETUP_TOKEN || !safeEqual(auth, `Bearer ${env.SETUP_TOKEN}`)) return new Response('Forbidden', { status: 403 });
      return Response.json(await setup(env, url.origin));
    }

    if (url.pathname === '/bots/ping' && request.method === 'POST') {
      const auth = request.headers.get('Authorization') ?? '';
      if (!env.SETUP_TOKEN || !safeEqual(auth, `Bearer ${env.SETUP_TOKEN}`)) return new Response('Forbidden', { status: 403 });
      const { bot, cmd = 'ping' } = (await request.json().catch(() => ({}))) as { bot?: string; cmd?: string };
      if (!READ_ONLY.includes(cmd)) return Response.json({ ok: false, error: 'read-only commands only' }, { status: 400 });
      return Response.json(await sendCommand(env, String(bot ?? ''), cmd));
    }

    if (url.pathname === '/health') return Response.json({ ok: true });
    return new Response('Not found', { status: 404 });
  },

  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(scheduled(env, event.scheduledTime));
  },
} satisfies ExportedHandler<Env>;
