alter table public.professionals add column infinite_tag text check (infinite_tag ~ '^[A-Za-z0-9_-]{1,100}$');
alter table public.shops add column store_infinite_tag text check (store_infinite_tag ~ '^[A-Za-z0-9_-]{1,100}$');

-- Only explicit, name-confirmed removals may be requested by a shop owner.
create function public.remove_confirmed_professionals(p_shop uuid, p_names jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  entry record;
begin
  if not exists(select 1 from public.shops where id=p_shop and owner_id=auth.uid() for update) then
    raise exception 'Somente o titular pode excluir funcionários.';
  end if;
  for entry in select * from jsonb_each_text(p_names) loop
    delete from public.professionals
      where shop_id=p_shop and id=entry.key::uuid and btrim(name)<>'' and name=entry.value;
    if not found then raise exception 'Cadastro alterado. Atualize a página e confira o nome.'; end if;
  end loop;
exception when foreign_key_violation then
  raise exception 'Há registros vinculados a este profissional. O histórico foi preservado.';
end;
$$;
revoke all on function public.remove_confirmed_professionals(uuid,jsonb) from public,anon;
grant execute on function public.remove_confirmed_professionals(uuid,jsonb) to authenticated;
revoke delete on public.professionals from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.reserve_infinitepay_checkout(
  p_user uuid, p_key text, p_shop uuid, p_kind text, p_details jsonb, p_tip_cents integer
)
RETURNS public.infinitepay_checkouts LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  checkout public.infinitepay_checkouts;
  receiver text;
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

  IF p_kind = 'booking' THEN
    SELECT round(s.price * coalesce(p.junior_price_percent, 100))::integer, p.infinite_tag
      INTO cents, receiver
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
    SELECT store_infinite_tag INTO receiver FROM public.shops WHERE id = p_shop;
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

  IF receiver IS NULL THEN
    SELECT handle INTO receiver FROM public.infinitepay_merchants WHERE shop_id = p_shop;
    IF NOT FOUND THEN RAISE EXCEPTION 'Esta loja ainda não configurou o checkout InfinitePay.'; END IF;
  END IF;

  INSERT INTO public.infinitepay_checkouts (client_id, shop_id, request_key, handle, amount_cents, appointment_id, order_id)
  VALUES (p_user, p_shop, p_key, receiver, cents, appointment, shop_order)
  RETURNING * INTO checkout;
  RETURN checkout;
END;
$$;
