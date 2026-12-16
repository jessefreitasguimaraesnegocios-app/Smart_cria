import React, { useState } from 'react';
import { supabase } from '../src/lib/supabase';
import { validPlanUrl } from '../lib/monthlyBilling';
import { getBrazilDateStringISO } from '../lib/brazilCalendarDate';
import type { Shop } from '../types';

export function MonthlyPayment({ shop, className }: { shop: Shop; className: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (shop.infinitePayPaidThrough && shop.infinitePayPaidThrough >= getBrazilDateStringISO()) {
    return <p className="text-sm font-medium">Ciclo pago até {shop.infinitePayPaidThrough.split('-').reverse().join('/')}.</p>;
  }
  if (validPlanUrl(shop.monthlyCheckout)) {
    return <a className={className} href={shop.monthlyCheckout} target="_blank" rel="noopener noreferrer">Ver plano na InfinitePay</a>;
  }
  if (shop.monthlyCheckout !== 'checkout') return null;

  async function pay() {
    setBusy(true);
    setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw Error('Entre novamente para pagar.');
      const response = await fetch('/api/partner/wallet', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent: 'monthly-checkout', expectedCents: Math.round(Number(shop.subscriptionAmount) * 100) }),
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw Error(result.error || 'Cobrança indisponível.');
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tente novamente.');
      setBusy(false);
    }
  }
  return <div>
    <button type="button" className={className} disabled={busy} onClick={pay}>
      {busy ? 'Abrindo InfinitePay…' : 'Pagar mensalidade'}
    </button>
    <p className="mt-2 text-xs">Pagamento único por ciclo. Se já pagou ou tem débito automático, aguarde a confirmação do administrador.</p>
    {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
  </div>;
}
