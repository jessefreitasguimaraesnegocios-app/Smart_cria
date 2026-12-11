CREATE TABLE public.infinitepay_merchants (
  shop_id uuid PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  handle text NOT NULL CHECK (handle ~ '^[^$[:space:]]+$'),
  secret_name text NOT NULL CHECK (secret_name ~ '^INFINITEPAY_SHOP_[A-F0-9]{32}$')
);

CREATE TABLE public.infinitepay_checkouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES auth.users(id),
  shop_id uuid NOT NULL REFERENCES public.shops(id),
  request_key text NOT NULL,
  handle text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents >= 100),
  appointment_id uuid,
  order_id uuid,
  checkout_url text,
  transaction_nsu text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'review')),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes',
  UNIQUE (client_id, request_key),
  CHECK (num_nonnulls(appointment_id, order_id) = 1)
);

ALTER TABLE public.infinitepay_merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.infinitepay_checkouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.infinitepay_merchants, public.infinitepay_checkouts FROM anon, authenticated;
GRANT SELECT ON public.infinitepay_merchants TO service_role;
GRANT SELECT, UPDATE ON public.infinitepay_checkouts TO service_role;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('PENDING', 'PAID', 'DELIVERED', 'CANCELLED'));

CREATE FUNCTION public.expire_infinitepay_checkouts()
RETURNS void LANGUAGE sql SET search_path = '' AS $$
  WITH expired AS (
    UPDATE public.infinitepay_checkouts
    SET status = 'expired'
    WHERE status = 'pending' AND expires_at + interval '2 minutes' <= now()
    RETURNING appointment_id, order_id
  ), cancelled_appointments AS (
    UPDATE public.appointments SET status = 'CANCELLED'
    WHERE status = 'PENDING' AND id IN (SELECT appointment_id FROM expired)
  )
  UPDATE public.orders SET status = 'CANCELLED'
  WHERE status = 'PENDING' AND id IN (SELECT order_id FROM expired);
$$;

CREATE FUNCTION public.reserve_infinitepay_checkout(
  p_user uuid, p_key text, p_shop uuid, p_kind text, p_details jsonb, p_tip_cents integer
)
RETURNS public.infinitepay_checkouts LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  checkout public.infinitepay_checkouts;
  merchant public.infinitepay_merchants;
  item record;
  product record;
  items jsonb := '[]';
  cents integer := 0;
  appointment uuid;
  shop_order uuid;
BEGIN
  PERFORM public.expire_infinitepay_checkouts();
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_key, 0));
  SELECT * INTO checkout FROM public.infinitepay_checkouts WHERE client_id = p_user AND request_key = p_key;
  IF FOUND THEN RETURN checkout; END IF;

  SELECT * INTO merchant FROM public.infinitepay_merchants WHERE shop_id = p_shop;
  IF NOT FOUND THEN RAISE EXCEPTION 'Esta loja ainda não configurou o checkout InfinitePay.'; END IF;

  IF p_kind = 'booking' THEN
    SELECT round(s.price * coalesce(p.junior_price_percent, 100))::integer
      INTO cents
    FROM public.services s
    JOIN public.professionals p ON p.shop_id = s.shop_id
    WHERE s.shop_id = p_shop AND s.id = (p_details->>'serviceId')::uuid
      AND p.id = (p_details->>'professionalId')::uuid;
    IF cents IS NULL OR p_tip_cents IS NULL OR p_tip_cents NOT IN (0, round(cents * 0.05), round(cents * 0.10), round(cents * 0.15)) THEN
      RAISE EXCEPTION 'Serviço, profissional ou gorjeta inválidos.';
    END IF;
    cents := cents + p_tip_cents;
    IF (p_details->>'date')::date + (p_details->>'time')::time <= now() AT TIME ZONE 'America/Sao_Paulo' THEN
      RAISE EXCEPTION 'Escolha um horário futuro.';
    END IF;
    IF cents < 100 THEN RAISE EXCEPTION 'O pagamento mínimo é R$ 1,00.'; END IF;
    INSERT INTO public.appointments (client_id, shop_id, service_id, professional_id, date, time, amount, status)
    VALUES (p_user, p_shop, (p_details->>'serviceId')::uuid, (p_details->>'professionalId')::uuid,
      (p_details->>'date')::date, (p_details->>'time')::time, cents / 100.0, 'PENDING')
    RETURNING id INTO appointment;
  ELSIF p_kind = 'order' THEN
    FOR item IN
      SELECT (line->>'productId')::uuid AS id, sum((line->>'quantity')::integer) AS quantity,
        min((line->>'quantity')::integer) AS min_quantity
      FROM jsonb_array_elements(p_details->'items') AS entries(line)
      GROUP BY 1 ORDER BY 1
    LOOP
      SELECT coalesce(promo_price, price) AS price, stock INTO product FROM public.products
      WHERE id = item.id AND shop_id = p_shop;
      IF NOT FOUND OR item.quantity IS NULL OR item.min_quantity < 1 OR item.quantity > coalesce(product.stock, 0) THEN
        RAISE EXCEPTION 'Um produto do pedido está indisponível na quantidade solicitada.';
      END IF;
      cents := cents + round(product.price * 100)::integer * item.quantity;
      items := items || jsonb_build_array(jsonb_build_object('productId', item.id, 'quantity', item.quantity, 'price', product.price));
    END LOOP;
    IF cents < 100 THEN RAISE EXCEPTION 'O pagamento mínimo é R$ 1,00.'; END IF;
    INSERT INTO public.orders (client_id, shop_id, items, total, status)
    VALUES (p_user, p_shop, items, cents / 100.0, 'PENDING') RETURNING id INTO shop_order;
  ELSE
    RAISE EXCEPTION 'Tipo de pagamento inválido.';
  END IF;

  INSERT INTO public.infinitepay_checkouts (client_id, shop_id, request_key, handle, amount_cents, appointment_id, order_id)
  VALUES (p_user, p_shop, p_key, merchant.handle, cents, appointment, shop_order)
  RETURNING * INTO checkout;
  RETURN checkout;
END;
$$;

CREATE FUNCTION public.confirm_infinitepay_checkout(p_id uuid, p_transaction text)
RETURNS text LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  checkout public.infinitepay_checkouts;
  item record;
  order_items jsonb;
  available integer;
BEGIN
  SELECT * INTO STRICT checkout FROM public.infinitepay_checkouts WHERE id = p_id FOR UPDATE;
  IF checkout.transaction_nsu = p_transaction THEN RETURN checkout.status; END IF;
  IF checkout.transaction_nsu IS NOT NULL THEN RAISE EXCEPTION 'Transação divergente.'; END IF;
  IF checkout.status <> 'pending' THEN
    checkout.status := 'review';
  ELSIF checkout.appointment_id IS NOT NULL THEN
    UPDATE public.appointments SET status = 'PAID' WHERE id = checkout.appointment_id AND status = 'PENDING';
    checkout.status := CASE WHEN FOUND THEN 'paid' ELSE 'review' END;
  ELSE
    SELECT items INTO order_items FROM public.orders WHERE id = checkout.order_id AND status = 'PENDING' FOR UPDATE;
    checkout.status := CASE WHEN FOUND THEN 'paid' ELSE 'review' END;
    FOR item IN SELECT * FROM jsonb_to_recordset(order_items) AS x("productId" uuid, quantity integer) ORDER BY "productId"
    LOOP
      SELECT stock INTO available FROM public.products WHERE id = item."productId" FOR UPDATE;
      IF NOT FOUND OR coalesce(available, 0) < item.quantity THEN checkout.status := 'review'; END IF;
    END LOOP;
    IF checkout.status = 'paid' THEN
      UPDATE public.orders SET status = 'PAID' WHERE id = checkout.order_id;
    END IF;
  END IF;
  UPDATE public.infinitepay_checkouts SET status = checkout.status, transaction_nsu = p_transaction WHERE id = p_id;
  RETURN checkout.status;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_infinitepay_checkouts() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reserve_infinitepay_checkout(uuid, text, uuid, text, jsonb, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_infinitepay_checkout(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_infinitepay_checkouts() TO service_role;
GRANT EXECUTE ON FUNCTION public.reserve_infinitepay_checkout(uuid, text, uuid, text, jsonb, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_infinitepay_checkout(uuid, text) TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('expire-infinitepay-checkouts', '* * * * *', 'SELECT public.expire_infinitepay_checkouts()');
  END IF;
END;
$$;
