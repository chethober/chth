export async function createDepositCheckoutIntent(
  input: {
    provider: 'stripe' | 'zarinpal' | 'manual' | 'crypto';
    referenceId: string;
    amountCents: number;
    currency: string;
    description: string;
    returnUrl: string;
  },
  secrets: { STRIPE_SECRET_KEY?: string; ZARINPAL_MERCHANT_ID?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ intentId: string; checkoutUrl: string }> {
  if (input.provider === 'zarinpal' && secrets.ZARINPAL_MERCHANT_ID) {
    try {
      const res = await fetchImpl('https://api.zarinpal.com/pg/v4/payment/request.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchant_id: secrets.ZARINPAL_MERCHANT_ID,
          amount: Math.max(1000, Math.round(input.amountCents * 10)),
          callback_url: input.returnUrl,
          description: input.description,
        }),
      });
      const data = (await res.json()) as { data?: { authority?: string } };
      if (data?.data?.authority) {
        return {
          intentId: data.data.authority,
          checkoutUrl: `https://www.zarinpal.com/pg/StartPay/${data.data.authority}`,
        };
      }
    } catch {
      /* fallback to offline sandbox intent */
    }
  }

  if (input.provider === 'stripe' && secrets.STRIPE_SECRET_KEY) {
    try {
      const form = new URLSearchParams({
        mode: 'payment',
        success_url: `${input.returnUrl}?deposit=success&ref=${input.referenceId}`,
        cancel_url: `${input.returnUrl}?deposit=cancel&ref=${input.referenceId}`,
        'line_items[0][price_data][currency]': input.currency.toLowerCase(),
        'line_items[0][price_data][product_data][name]': input.description,
        'line_items[0][price_data][unit_amount]': String(Math.max(50, input.amountCents)),
        'line_items[0][quantity]': '1',
      });
      const res = await fetchImpl('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secrets.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form,
      });
      const data = (await res.json()) as { id?: string; url?: string };
      if (data?.id && data?.url) {
        return { intentId: data.id, checkoutUrl: data.url };
      }
    } catch {
      /* fallback */
    }
  }

  const intentId = `${input.provider}_${crypto.randomUUID()}`;
  return {
    intentId,
    checkoutUrl: `${input.returnUrl}${input.returnUrl.includes('?') ? '&' : '?'}deposit_intent=${intentId}`,
  };
}
