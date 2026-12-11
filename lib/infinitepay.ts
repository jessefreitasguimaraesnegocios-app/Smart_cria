import { supabase } from '../src/lib/supabase';

export const infinitePayEnabled = import.meta.env.VITE_PAYMENT_PROVIDER === 'infinitepay';

export function usesInfinitePayCheckout(shopId: string): boolean {
  return infinitePayEnabled || import.meta.env.VITE_INFINITEPAY_PILOT_SHOP_ID === shopId;
}

export async function callInfinitePay(body: object) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Faça login novamente para consultar ou pagar.');

  const response = await fetch(
    new URL('/functions/v1/infinitepay-checkout', import.meta.env.VITE_SUPABASE_URL),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body),
    },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'O checkout InfinitePay está indisponível.');
  return data as Record<string, unknown>;
}
