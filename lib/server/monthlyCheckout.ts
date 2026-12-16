import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { monthlyCents } from '../monthlyBilling';
import { getBrazilDateStringISO } from '../brazilCalendarDate';

export async function monthlyCheckout(db: SupabaseClient, shopId: string, userId: string, expected: unknown) {
  const { data: shop, error } = await db.from('shops')
    .select('name, subscription_amount, monthly_checkout, infinitepay_paid_through')
    .eq('id', shopId).eq('owner_id', userId).maybeSingle();
  if (error) throw error;
  if (!shop || shop.monthly_checkout !== 'checkout') throw Error('Plano indisponível.');
  const price = monthlyCents(Number(shop.subscription_amount));
  if (!price || price !== expected) throw Error('Atualize a página para conferir a mensalidade.');
  const paid = shop.infinitepay_paid_through;
  if (paid && paid >= getBrazilDateStringISO()) throw Error('Ciclo já pago.');

  const links = 'monthly_checkout_links';
  const { error: cleanup } = await db.from(links).delete().eq('shop_id', shopId)
    .lte('expires_at', new Date().toISOString());
  if (cleanup) throw cleanup;
  const lookup = async () => {
    const { data, error } = await db.from(links).select('url, amount_cents, paid_through')
      .eq('shop_id', shopId).maybeSingle();
    if (error) throw error;
    if (data && (data.amount_cents !== price || data.paid_through !== paid)) {
      throw Error('Aguarde a expiração da cobrança anterior.');
    }
    return data?.url;
  };
  const cached = await lookup();
  if (cached) return cached;
  const key = process.env.INFINITEPAY_PLATFORM_API_KEY?.trim();
  if (!key) throw Error('Checkout não configurado.');
  const expires = new Date(Date.now() + 15 * 60_000).toISOString();
  const response = await fetch('https://api.checkout.infinitepay.io/links', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': key },
    body: JSON.stringify({
      order_nsu: randomUUID(),
      items: [{ description: 'Mensalidade Smart Cria · ' + shop.name + ' · ' + shopId.slice(0, 8), quantity: 1, price }],
      options: { single_payment: true, require_delivery_address: false, valid_until: expires },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error('Falha na InfinitePay.');
  const url = new URL((await response.json()).url);
  if (url.protocol !== 'https:' || url.username || url.password ||
    !/(^|\.)infinitepay\.(io|com\.br)$/.test(url.hostname)) throw Error('Link inválido.');
  const result = await db.from(links).insert({
    shop_id: shopId, amount_cents: price, paid_through: paid, expires_at: expires, url: url.href,
  });
  if (result.error && result.error.code !== '23505') throw result.error;
  // Cliques simultâneos recebem somente o link que venceu a inserção.
  const saved = await lookup();
  if (!saved) throw Error('Link expirado.');
  return saved;
}
