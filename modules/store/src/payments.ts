export type StorePaymentMethod = 'cod' | 'card_to_card' | 'zarinpal' | 'stripe' | 'manual' | 'crypto';

export interface StorePaymentIntentInput {
  provider: StorePaymentMethod;
  referenceId: string;
  amountCents: number;
  currency: string;
  description: string;
  returnUrl: string;
  customerPhone?: string;
  customerEmail?: string;
}

export interface StorePaymentIntentResult {
  provider: StorePaymentMethod;
  /** Mapped strictly to tenant-schema.sql CHECK ('stripe','zarinpal','crypto','manual') for payment_transactions. */
  dbProvider: 'stripe' | 'zarinpal' | 'crypto' | 'manual';
  intentId: string;
  checkoutUrl: string;
  status: 'requires_action' | 'pending_cod' | 'awaiting_receipt' | 'pending_manual';
  raw: Record<string, unknown>;
}

export async function createStorePaymentIntent(
  input: StorePaymentIntentInput,
  config: { STRIPE_SECRET_KEY?: string; ZARINPAL_MERCHANT_ID?: string } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<StorePaymentIntentResult> {
  if (input.provider === 'cod') {
    const intentId = `cod_${crypto.randomUUID().slice(0, 12)}`;
    return {
      provider: 'cod',
      dbProvider: 'manual',
      intentId,
      checkoutUrl: input.returnUrl,
      status: 'pending_cod',
      raw: { method: 'cod', referenceId: input.referenceId },
    };
  }

  if (input.provider === 'card_to_card') {
    const intentId = `c2c_${crypto.randomUUID().slice(0, 12)}`;
    return {
      provider: 'card_to_card',
      dbProvider: 'manual',
      intentId,
      checkoutUrl: input.returnUrl,
      status: 'awaiting_receipt',
      raw: { method: 'card_to_card', referenceId: input.referenceId },
    };
  }

  if (input.provider === 'zarinpal') {
    const merchantId = config.ZARINPAL_MERCHANT_ID || '';
    const fallbackAuth = `A00000000000000000000000000${crypto.randomUUID().replace(/-/g, '').slice(0, 9)}`;
    if (!merchantId) {
      const url = new URL(input.returnUrl);
      url.searchParams.set('provider', 'zarinpal');
      url.searchParams.set('Authority', fallbackAuth);
      url.searchParams.set('Status', 'OK');
      return {
        provider: 'zarinpal',
        dbProvider: 'zarinpal',
        intentId: fallbackAuth,
        checkoutUrl: url.toString(),
        status: 'requires_action',
        raw: { mode: 'stub', referenceId: input.referenceId },
      };
    }

    const res = await fetchImpl('https://api.zarinpal.com/pg/v4/payment/request.json', {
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
    const data = (await res.json()) as { data?: { authority?: string }; errors?: { message?: string } };
    if (!res.ok || !data.data?.authority) {
      throw new Error(data.errors?.message || `Zarinpal request failed (${res.status})`);
    }
    return {
      provider: 'zarinpal',
      dbProvider: 'zarinpal',
      intentId: data.data.authority,
      checkoutUrl: `https://www.zarinpal.com/pg/StartPay/${data.data.authority}`,
      status: 'requires_action',
      raw: data as unknown as Record<string, unknown>,
    };
  }

  if (input.provider === 'stripe') {
    const apiKey = config.STRIPE_SECRET_KEY || '';
    const intentId = `pi_stripe_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
    if (!apiKey) {
      const url = new URL(input.returnUrl);
      url.searchParams.set('provider', 'stripe');
      url.searchParams.set('intent', intentId);
      url.searchParams.set('status', 'succeeded');
      return {
        provider: 'stripe',
        dbProvider: 'stripe',
        intentId,
        checkoutUrl: url.toString(),
        status: 'requires_action',
        raw: { mode: 'stub', referenceId: input.referenceId },
      };
    }
    const body = new URLSearchParams({
      mode: 'payment',
      success_url: input.returnUrl,
      cancel_url: input.returnUrl,
      'line_items[0][price_data][currency]': input.currency.toLowerCase(),
      'line_items[0][price_data][product_data][name]': input.description.slice(0, 120),
      'line_items[0][price_data][unit_amount]': String(Math.max(50, Math.round(input.amountCents))),
      'line_items[0][quantity]': '1',
      client_reference_id: input.referenceId,
    });
    const res = await fetchImpl('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const data = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!res.ok || !data.id || !data.url) {
      throw new Error(data.error?.message || `Stripe error (${res.status})`);
    }
    return {
      provider: 'stripe',
      dbProvider: 'stripe',
      intentId: data.id,
      checkoutUrl: data.url,
      status: 'requires_action',
      raw: data as unknown as Record<string, unknown>,
    };
  }

  const intentId = `man_${crypto.randomUUID().slice(0, 12)}`;
  return {
    provider: input.provider === 'crypto' ? 'crypto' : 'manual',
    dbProvider: input.provider === 'crypto' ? 'crypto' : 'manual',
    intentId,
    checkoutUrl: input.returnUrl,
    status: 'pending_manual',
    raw: { mode: input.provider, referenceId: input.referenceId },
  };
}

export async function verifyZarinpalGatewayPayment(
  input: { authority: string; amount: number; status: string },
  config: { ZARINPAL_MERCHANT_ID?: string } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<{ valid: boolean; refId?: string; status: 'succeeded' | 'failed'; error?: string }> {
  if (String(input.status || '').toUpperCase() !== 'OK') {
    return { valid: false, status: 'failed', error: 'Cancelled or failed at gateway.' };
  }
  const merchantId = config.ZARINPAL_MERCHANT_ID || '';
  if (!merchantId) {
    return { valid: true, status: 'succeeded', refId: `ZP-${input.authority.slice(-6)}` };
  }
  const res = await fetchImpl('https://api.zarinpal.com/pg/v4/payment/verify.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ merchant_id: merchantId, amount: Math.round(input.amount), authority: input.authority }),
  });
  const data = (await res.json()) as { data?: { code?: number; ref_id?: number }; errors?: { message?: string } };
  if (res.ok && (data.data?.code === 100 || data.data?.code === 101)) {
    return { valid: true, status: 'succeeded', refId: String(data.data?.ref_id || input.authority) };
  }
  return { valid: false, status: 'failed', error: data.errors?.message || 'Verification rejected.' };
}
