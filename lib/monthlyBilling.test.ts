import { afterEach, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { monthlyPriceForShop, validPlanUrl, monthlyCents } from './monthlyBilling';
import { monthlyCheckout } from './server/monthlyCheckout';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('mantém o preço padrão nas outras lojas e preserva os centavos', () => {
  const standard = { subscriptionAmount: 299.99 };
  const own = { subscriptionAmount: 159.99, monthlyCheckout: 'checkout' };
  expect(monthlyPriceForShop(own, true, 169.99)).toBe(159.99);
  expect(monthlyPriceForShop(standard, true, 169.99)).toBe(169.99);
  expect(monthlyPriceForShop(standard, false, 169.99)).toBe(299.99);
  expect(monthlyCents(159.99)).toBe(15999);
  for (const invalid of [0, -1, NaN, '100', 1.001]) expect(monthlyCents(invalid)).toBeNull();
});

it('aceita somente links de planos da InfinitePay', () => {
  expect(validPlanUrl('https://invoice.infinitepay.io/plans/loja-1/abc123')).toBe(true);
  expect(validPlanUrl('https://invoice.infinitepay.io.example.org/plans/a/b')).toBe(false);
  expect(validPlanUrl('javascript:alert(1)')).toBe(false);
});

it('confere titular, valor e ciclo e reutiliza a cobrança da loja', async () => {
  const shop = { name: 'Loja', subscription_amount: 159.99, monthly_checkout: 'checkout', infinitepay_paid_through: null as string | null };
  let link: unknown;
  const db = { from(table: string) {
    const filters: Record<string, string> = {};
    return {
      select() { return this; }, delete() { return this; }, lte() { return {}; },
      eq(k: string, v: string) { filters[k] = v; return this; },
      insert(row: unknown) { link = row; return {}; },
      maybeSingle() {
        if (table === 'shops') return { data: filters.id === 'shop' && filters.owner_id === 'owner' ? shop : null };
        return { data: filters.shop_id === 'shop' ? link : null };
      },
    };
  } } as unknown as SupabaseClient;
  const url = 'https://checkout.infinitepay.io/exemplo';
  const request = vi.fn(async (_url: string, _init: RequestInit) => ({ ok: true, json: async () => ({ url }) }));
  vi.stubGlobal('fetch', request);
  vi.stubEnv('INFINITEPAY_PLATFORM_API_KEY', 'test');
  await expect(monthlyCheckout(db, 'shop', 'other', 15999)).rejects.toThrow();
  await expect(monthlyCheckout(db, 'shop', 'owner', 100)).rejects.toThrow();
  shop.infinitepay_paid_through = '2099-01-01';
  await expect(monthlyCheckout(db, 'shop', 'owner', 15999)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  shop.infinitepay_paid_through = null;
  for (let i = 0; i < 2; i++) expect(await monthlyCheckout(db, 'shop', 'owner', 15999)).toBe(url);
  expect(request).toHaveBeenCalledTimes(1);
  const body = JSON.parse(String(request.mock.calls[0][1].body));
  expect(body.items[0].price).toBe(15999);
  expect(body.options.single_payment).toBe(true);
});
