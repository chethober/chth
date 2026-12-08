import type {
  PaymentAdapter,
  PaymentIntentInput,
  PaymentIntentOutput,
  PaymentProviderId,
  PaymentWebhookVerification,
} from '@chth/types';

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class StripeAdapter implements PaymentAdapter {
  readonly id = 'stripe' as const;
  readonly displayName = 'Stripe (Cards & Apple/Google Pay)';

  async createCheckoutIntent(
    input: PaymentIntentInput,
    config: Record<string, string> = {},
  ): Promise<PaymentIntentOutput> {
    const apiKey = config.STRIPE_SECRET_KEY;
    const intentId = `pi_stripe_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    if (!apiKey) {
      // Clean stub mode when Stripe secret is not configured in local dev / preview
      const url = new URL(input.returnUrl);
      url.searchParams.set('provider', 'stripe');
      url.searchParams.set('intent', intentId);
      url.searchParams.set('status', 'succeeded');
      return {
        provider: 'stripe',
        intentId,
        checkoutUrl: url.toString(),
        status: 'requires_action',
        clientSecret: `${intentId}_secret_stub`,
        raw: { mode: 'stub', referenceId: input.referenceId },
      };
    }

    const body = new URLSearchParams({
      mode: 'payment',
      success_url: input.returnUrl,
      cancel_url: input.cancelUrl || input.returnUrl,
      'line_items[0][price_data][currency]': input.currency.toLowerCase(),
      'line_items[0][price_data][product_data][name]': input.description.slice(0, 120),
      'line_items[0][price_data][unit_amount]': String(Math.max(50, Math.round(input.amountCents))),
      'line_items[0][quantity]': '1',
      client_reference_id: input.referenceId,
    });
    if (input.customerEmail) body.set('customer_email', input.customerEmail);

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    const data = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!res.ok || !data.id || !data.url) {
      throw new Error(data.error?.message || `Stripe Checkout error (${res.status})`);
    }
    return {
      provider: 'stripe',
      intentId: data.id,
      checkoutUrl: data.url,
      status: 'requires_action',
      raw: data as unknown as Record<string, unknown>,
    };
  }

  async verifyWebhook(
    request: Request,
    config: Record<string, string> = {},
  ): Promise<PaymentWebhookVerification> {
    const raw = await request.text();
    const secret = config.STRIPE_WEBHOOK_SECRET;
    if (secret) {
      const sigHeader = request.headers.get('Stripe-Signature') || '';
      const parts = Object.fromEntries(sigHeader.split(',').map((kv) => kv.split('=')));
      if (!parts.t || !parts.v1) {
        return { valid: false, provider: 'stripe', eventType: 'unknown', error: 'Missing Stripe signature' };
      }
      const expected = await hmacSha256Hex(secret, `${parts.t}.${raw}`);
      if (expected !== parts.v1) {
        return { valid: false, provider: 'stripe', eventType: 'unknown', error: 'Invalid Stripe signature' };
      }
    }
    try {
      const evt = JSON.parse(raw) as {
        type?: string;
        data?: { object?: { id?: string; client_reference_id?: string; amount_total?: number; currency?: string } };
      };
      const obj = evt.data?.object;
      return {
        valid: true,
        provider: 'stripe',
        eventType: evt.type || 'checkout.session.completed',
        referenceId: obj?.client_reference_id,
        intentId: obj?.id,
        paidAmountCents: obj?.amount_total,
        currency: obj?.currency?.toUpperCase(),
        status: evt.type?.includes('failed') ? 'failed' : 'succeeded',
      };
    } catch {
      return { valid: false, provider: 'stripe', eventType: 'invalid_json', error: 'Invalid JSON payload' };
    }
  }
}

export class ZarinpalAdapter implements PaymentAdapter {
  readonly id = 'zarinpal' as const;
  readonly displayName = 'Zarinpal (Shetab / IRR)';

  async createCheckoutIntent(
    input: PaymentIntentInput,
    config: Record<string, string> = {},
  ): Promise<PaymentIntentOutput> {
    const merchantId = config.ZARINPAL_MERCHANT_ID;
    const authority = `A00000000000000000000000000${crypto.randomUUID().replace(/-/g, '').slice(0, 9)}`;
    if (!merchantId) {
      const url = new URL(input.returnUrl);
      url.searchParams.set('provider', 'zarinpal');
      url.searchParams.set('Authority', authority);
      url.searchParams.set('Status', 'OK');
      return {
        provider: 'zarinpal',
        intentId: authority,
        checkoutUrl: url.toString(),
        status: 'requires_action',
        raw: { mode: 'stub', referenceId: input.referenceId },
      };
    }

    const res = await fetch('https://api.zarinpal.com/pg/v4/payment/request.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: Math.max(1000, Math.round(input.amountCents)),
        description: input.description.slice(0, 255),
        callback_url: input.returnUrl,
        metadata: {
          order_id: input.referenceId,
          ...(input.customerPhone ? { mobile: input.customerPhone } : {}),
          ...(input.customerEmail ? { email: input.customerEmail } : {}),
        },
      }),
    });
    const data = (await res.json()) as { data?: { authority?: string; code?: number }; errors?: { message?: string } };
    if (!res.ok || !data.data?.authority) {
      throw new Error(data.errors?.message || `Zarinpal error (${res.status})`);
    }
    return {
      provider: 'zarinpal',
      intentId: data.data.authority,
      checkoutUrl: `https://www.zarinpal.com/pg/StartPay/${data.data.authority}`,
      status: 'requires_action',
      raw: data as unknown as Record<string, unknown>,
    };
  }

  async verifyWebhook(request: Request): Promise<PaymentWebhookVerification> {
    try {
      const payload = (await request.json()) as {
        authority?: string;
        reference_id?: string;
        amount?: number;
        status?: string;
      };
      const ok = String(payload.status || '').toUpperCase() === 'OK' || payload.status === 'succeeded';
      return {
        valid: true,
        provider: 'zarinpal',
        eventType: ok ? 'zarinpal.verified' : 'zarinpal.failed',
        referenceId: payload.reference_id,
        intentId: payload.authority,
        paidAmountCents: payload.amount,
        currency: 'IRR',
        status: ok ? 'succeeded' : 'failed',
      };
    } catch {
      return { valid: false, provider: 'zarinpal', eventType: 'invalid', error: 'Invalid callback payload' };
    }
  }
}

export class CryptoAdapter implements PaymentAdapter {
  readonly id = 'crypto' as const;
  readonly displayName = 'Crypto (TON / USDT)';

  async createCheckoutIntent(input: PaymentIntentInput): Promise<PaymentIntentOutput> {
    const intentId = `cry_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const url = new URL(input.returnUrl);
    url.searchParams.set('provider', 'crypto');
    url.searchParams.set('intent', intentId);
    return {
      provider: 'crypto',
      intentId,
      checkoutUrl: url.toString(),
      status: 'pending',
      raw: { network: 'TON/TRC20', referenceId: input.referenceId, amountCents: input.amountCents },
    };
  }

  async verifyWebhook(request: Request): Promise<PaymentWebhookVerification> {
    try {
      const payload = (await request.json()) as {
        intent_id?: string;
        reference_id?: string;
        amount_cents?: number;
        tx_hash?: string;
      };
      return {
        valid: Boolean(payload.tx_hash || payload.intent_id),
        provider: 'crypto',
        eventType: 'crypto.confirmed',
        intentId: payload.intent_id,
        referenceId: payload.reference_id,
        paidAmountCents: payload.amount_cents,
        status: payload.tx_hash ? 'succeeded' : 'pending',
      };
    } catch {
      return { valid: false, provider: 'crypto', eventType: 'invalid', error: 'Invalid crypto webhook' };
    }
  }
}

export class ManualInvoiceAdapter implements PaymentAdapter {
  readonly id = 'manual' as const;
  readonly displayName = 'Cash / Bank Transfer / Manual Invoice';

  async createCheckoutIntent(input: PaymentIntentInput): Promise<PaymentIntentOutput> {
    const intentId = `man_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
    const url = new URL(input.returnUrl);
    url.searchParams.set('provider', 'manual');
    url.searchParams.set('intent', intentId);
    return {
      provider: 'manual',
      intentId,
      checkoutUrl: url.toString(),
      status: 'pending',
      raw: { referenceId: input.referenceId },
    };
  }

  async verifyWebhook(request: Request): Promise<PaymentWebhookVerification> {
    try {
      const payload = (await request.json()) as { intent_id?: string; reference_id?: string; amount_cents?: number };
      return {
        valid: true,
        provider: 'manual',
        eventType: 'manual.settled',
        intentId: payload.intent_id,
        referenceId: payload.reference_id,
        paidAmountCents: payload.amount_cents,
        status: 'succeeded',
      };
    } catch {
      return { valid: false, provider: 'manual', eventType: 'invalid', error: 'Invalid manual settlement payload' };
    }
  }
}

const ADAPTERS: Record<PaymentProviderId, PaymentAdapter> = {
  stripe: new StripeAdapter(),
  zarinpal: new ZarinpalAdapter(),
  crypto: new CryptoAdapter(),
  manual: new ManualInvoiceAdapter(),
};

export function getPaymentAdapter(provider: PaymentProviderId = 'stripe'): PaymentAdapter {
  return ADAPTERS[provider] ?? ADAPTERS.manual;
}

export function listPaymentAdapters(): PaymentAdapter[] {
  return Object.values(ADAPTERS);
}
