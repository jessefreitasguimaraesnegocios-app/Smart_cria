import { createClient, type User } from "https://esm.sh/@supabase/supabase-js@2.100.1";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const base = "https://api.checkout.infinitepay.io";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const identifier = /^[A-Za-z0-9_-]{1,180}$/;
const projectUrl = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(projectUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

interface Checkout {
  id: string;
  shop_id: string;
  client_id: string;
  handle: string;
  status: string;
  expires_at: string;
  amount_cents: number;
  checkout_url: string | null;
  appointment_id: string | null;
  order_id: string | null;
}

function reply(body: object, status = 200) {
  return new Response(JSON.stringify(body), { headers, status });
}

function contactText(value: unknown) {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

function contactPhone(value: unknown) {
  const phone = contactText(value)?.replace(/[\s().-]/g, "");
  if (!phone) return undefined;
  if (/^\+[1-9]\d{7,14}$/.test(phone)) return phone;
  if (/^[1-9]\d{9,10}$/.test(phone)) return `+55${phone}`;
  if (/^55[1-9]\d{9,10}$/.test(phone)) return `+${phone}`;
  return undefined;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return reply({ error: "Método inválido." }, 405);

  try {
    const body = await request.json();
    if (!body || typeof body !== "object") return reply({ error: "Dados inválidos." }, 400);
    const webhook = new URL(request.url).searchParams.get("webhook") === "1";
    let user: User | null = null;
    if (!webhook) {
      const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token) return reply({ error: "Faça login novamente." }, 401);
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return reply({ error: "Faça login novamente." }, 401);
      user = data.user;
    }
    const userId = user?.id;

    if (webhook || body.action === "confirm") {
      const id = body.order_nsu;
      const transaction = body.transaction_nsu;
      const slug = webhook ? body.invoice_slug : body.slug;
      if (typeof id !== "string" || !uuid.test(id) || typeof transaction !== "string" ||
          !identifier.test(transaction) || typeof slug !== "string" || !identifier.test(slug)) {
        return reply({ error: "Referência de pagamento inválida." }, 400);
      }

      const { data: checkout, error } = await admin.from("infinitepay_checkouts")
        .select("id, client_id, handle, amount_cents, transaction_nsu, status").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!checkout || (!webhook && checkout.client_id !== userId)) return reply({ error: "Pagamento não encontrado." }, 404);
      if (checkout.transaction_nsu === transaction) return reply({ status: checkout.status });
      if (checkout.transaction_nsu) return reply({ error: "Referência de transação divergente." }, 409);

      const result = await fetch(base + "/payment_check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle: checkout.handle, order_nsu: id, transaction_nsu: transaction, slug }),
        signal: AbortSignal.timeout(8000),
      });
      if (!result.ok) return reply({ error: "A confirmação está temporariamente indisponível." }, 502);
      const check = await result.json();
      if (check.success !== true || check.paid !== true) return reply({ status: "pending" }, webhook ? 503 : 200);
      if (check.amount !== checkout.amount_cents) return reply({ error: "Valor da transação divergente." }, 409);
      const confirmed = await admin.rpc("confirm_infinitepay_checkout", { p_id: id, p_transaction: transaction });
      if (confirmed.error) throw confirmed.error;
      return reply({ status: confirmed.data });
    }

    if (!user) return reply({ error: "Faça login novamente." }, 401);
    const kind = body.recordType;
    const details = kind === "booking" ? body.booking : body.order;
    const shopId = details?.shopId;
    const key = body.idempotencyKey;
    const tip = body.tip ?? 0;
    if ((kind !== "booking" && kind !== "order") || typeof shopId !== "string" || !uuid.test(shopId) ||
        typeof key !== "string" || key.length < 1 || key.length > 180 || typeof tip !== "number" ||
        !Number.isFinite(tip) || tip < 0 || tip > 100000 ||
        (kind === "order" && (!Array.isArray(details.items) || details.items.length < 1 || details.items.length > 100 ||
          details.items.some((item: { productId?: string; quantity?: number } | null) =>
            !item || !uuid.test(item.productId ?? "") || !Number.isSafeInteger(item.quantity) ||
            Number(item.quantity) < 1 || Number(item.quantity) > 10000)))) {
      return reply({ error: "Dados da compra inválidos." }, 400);
    }

    const rate = await admin.rpc("security_check_rate_limit", {
      p_route: "infinitepay-checkout", p_subject: userId, p_limit: 12, p_window_seconds: 60,
    });
    if (rate.error) throw rate.error;
    if (!rate.data) return reply({ error: "Muitas tentativas. Aguarde um minuto." }, 429);

    const { data: merchant, error: merchantError } = await admin.from("infinitepay_merchants")
      .select("handle, secret_name").eq("shop_id", shopId).maybeSingle();
    if (merchantError) throw merchantError;
    const shopKey = merchant && Deno.env.get(merchant.secret_name);
    const publicUrl = Deno.env.get("INFINITEPAY_RETURN_URL");
    if (!publicUrl || (merchant && !shopKey)) return reply({ error: "O checkout InfinitePay ainda não está disponível para esta loja." }, 503);

    const { data: checkout, error: reserveError } = await admin.rpc("reserve_infinitepay_checkout", {
      p_user: userId, p_key: key, p_shop: shopId, p_kind: kind, p_details: details, p_tip_cents: Math.round(tip * 100),
    }).single<Checkout>();
    if (reserveError) {
      if (reserveError.code === "P0001") return reply({ error: reserveError.message }, 409);
      if (reserveError.code?.startsWith("22") || reserveError.code === "23502") return reply({ error: "Dados da compra inválidos." }, 400);
      throw reserveError;
    }
    if (!checkout || checkout.shop_id !== shopId || checkout.client_id !== userId || checkout.status !== "pending" ||
        Date.parse(checkout.expires_at) <= Date.now()) return reply({ error: "Reabra o checkout para criar uma nova cobrança." }, 409);

    // The reservation fixes the receiver. A shop key would override a different InfiniteTag.
    const apiKey = checkout.handle === merchant?.handle ? shopKey : undefined;
    let invoiceUrl = checkout.checkout_url;
    if (!invoiceUrl) {
      const { data: profile, error: profileError } = await admin.from("profiles")
        .select("full_name, phone").eq("id", user.id).maybeSingle();
      if (profileError) console.error("InfinitePay customer profile lookup failed", profileError.code);

      const name = contactText(profile?.full_name) ?? contactText(user.user_metadata?.full_name) ??
        contactText(user.user_metadata?.name);
      const email = contactText(user.email);
      const phone_number = contactPhone(profile?.phone) ?? contactPhone(user.phone);
      const customer = name || email || phone_number ? { name, email, phone_number } : undefined;

      const result = await fetch(base + "/links", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(apiKey ? { "X-Api-Key": apiKey } : {}) },
        body: JSON.stringify({
          handle: checkout.handle,
          customer,
          order_nsu: checkout.id,
          items: [{ description: kind === "booking" ? "Agendamento Smart Cria" : "Pedido Smart Cria", quantity: 1, price: checkout.amount_cents }],
          redirect_url: publicUrl,
          webhook_url: projectUrl.replace(/\/$/, "") + "/functions/v1/infinitepay-checkout?webhook=1",
          options: apiKey ? {
            require_delivery_address: false,
            single_payment: true,
            valid_until: new Date(checkout.expires_at).toISOString(),
          } : undefined,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!result.ok) {
        console.error("InfinitePay link status", result.status, checkout.id);
        return reply({ error: "A InfinitePay não conseguiu gerar o link. Tente novamente." }, 502);
      }
      const link = await result.json();
      const url = new URL(link.url);
      if (url.protocol !== "https:" || !["infinitepay.io", "infinitepay.com.br"].some(
        (domain) => url.hostname === domain || url.hostname.endsWith("." + domain),
      ) || url.username || url.password) throw Error("URL de checkout inválida");
      const saved = await admin.from("infinitepay_checkouts").update({ checkout_url: url.href })
        .eq("id", checkout.id).eq("status", "pending").is("checkout_url", null).select("checkout_url").maybeSingle();
      if (saved.error) throw saved.error;
      if (saved.data) {
        invoiceUrl = saved.data.checkout_url;
      } else {
        const current = await admin.from("infinitepay_checkouts").select("checkout_url")
          .eq("id", checkout.id).eq("status", "pending").single();
        if (current.error) throw current.error;
        invoiceUrl = current.data.checkout_url;
      }
    }
    return reply({ success: true, invoiceUrl, appointmentId: checkout.appointment_id, orderId: checkout.order_id });
  } catch (error) {
    console.error("InfinitePay checkout:", error instanceof Error ? error.name : "database error");
    return reply({ error: "Não foi possível processar o pagamento. Tente novamente." }, 500);
  }
});
