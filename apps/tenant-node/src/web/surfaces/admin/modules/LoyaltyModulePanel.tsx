import React from 'react';
import { Card, useUiTranslator } from '@chth/ui';

export default function LoyaltyModulePanel() {
  const tr = useUiTranslator();
  return (
    <Card title={tr('Customer Loyalty, Cashback & Wallets')} subtitle={tr('Stamps, points, and stored-value cashback ledger')}>
      <p style={{ opacity: 0.8, margin: 0 }}>
        {tr('Orders linked to CRM customers automatically accrue loyalty points and 2% wallet cashback.')}
      </p>
    </Card>
  );
}
