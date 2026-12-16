export function validPlanUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/invoice\.infinitepay\.io\/plans\/[\w-]+\/[\w-]+\/?$/.test(value);
}

export function monthlyCents(amount: unknown) {
  if (typeof amount !== 'number' || amount < 1 || amount > 999999 || !Number.isFinite(amount)) return null;
  const cents = Math.round(amount * 100);
  return cents / 100 === amount ? cents : null;
}

export function monthlyPriceForShop(shop: { monthlyCheckout?: string | null; subscriptionAmount?: number },
  infinite: boolean, standard: number) {
  return infinite && !shop.monthlyCheckout && Number.isFinite(standard) && standard > 0
    ? standard : shop.subscriptionAmount ?? 99;
}
