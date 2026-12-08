export const PAYMENT_PROVIDERS = [
  'stripe',
  'zarinpal',
  'crypto',
  'manual',
] as const;

export type PaymentProviderId = (typeof PAYMENT_PROVIDERS)[number];

export interface PaymentIntentInput {
  referenceId: string;
  amountCents: number;
  currency: string;
  description: string;
  customerEmail?: string;
  customerPhone?: string;
  returnUrl: string;
  cancelUrl?: string;
  metadata?: Record<string, string>;
}

export interface PaymentIntentOutput {
  provider: PaymentProviderId;
  intentId: string;
  checkoutUrl: string;
  status: 'requires_action' | 'pending' | 'succeeded';
  clientSecret?: string;
  raw?: Record<string, unknown>;
}

export interface PaymentWebhookVerification {
  valid: boolean;
  provider: PaymentProviderId;
  eventType: string;
  referenceId?: string;
  intentId?: string;
  paidAmountCents?: number;
  currency?: string;
  status?: 'succeeded' | 'failed' | 'refunded' | 'pending';
  error?: string;
}

export interface PaymentAdapter {
  readonly id: PaymentProviderId;
  readonly displayName: string;
  createCheckoutIntent(
    input: PaymentIntentInput,
    config?: Record<string, string>,
  ): Promise<PaymentIntentOutput>;
  verifyWebhook(
    request: Request,
    config?: Record<string, string>,
  ): Promise<PaymentWebhookVerification>;
}
