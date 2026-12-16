// Only the Smart Cria backend may issue single-use platform links.
Deno.serve(async (req) => {
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const key = Deno.env.get('INFINITEPAY_SHOP_77AF3A68EA7A42FBA6B9BF592300F05F')?.trim();
  if (!key?.startsWith('inc') || !key.endsWith('u4U')) {
    console.error('Platform checkout configuration mismatch');
    return new Response(null, { status: 503 });
  }
  if (!service || req.headers.get('authorization') !== 'Bearer ' + service) return new Response(null, { status: 403 });
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const data = await req.json().catch(() => null);
  if (data?.check === true) return Response.json({ ready: true });
  const item = data?.items?.[0];
  if (!Number.isSafeInteger(item?.price) || item.price < 100 || item.price > 99999900 ||
      !item.description?.startsWith('Mensalidade Smart Cria') || !data.options?.single_payment) {
    return new Response(null, { status: 400 });
  }
  const response = await fetch('https://api.checkout.infinitepay.io/links', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': key },
    body: JSON.stringify({ handle: 'jesse-freitas-83o', order_nsu: data.order_nsu,
      items: [{ description: item.description, quantity: 1, price: item.price }],
      options: { single_payment: true, require_delivery_address: false, valid_until: data.options.valid_until } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return new Response(null, { status: 502 });
  return Response.json({ url: (await response.json()).url });
});
