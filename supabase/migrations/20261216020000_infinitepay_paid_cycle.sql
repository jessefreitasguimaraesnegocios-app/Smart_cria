ALTER TABLE public.shops ADD COLUMN infinitepay_paid_through date;

CREATE FUNCTION public.protect_infinitepay_paid_cycle()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.infinitepay_paid_through IS NOT NULL THEN
        RAISE EXCEPTION 'Somente o administrativo pode registrar o ciclo pago.' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.infinitepay_paid_through IS DISTINCT FROM OLD.infinitepay_paid_through THEN
      RAISE EXCEPTION 'Somente o administrativo pode registrar o ciclo pago.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER shops_protect_infinitepay_paid_cycle
BEFORE INSERT OR UPDATE OF infinitepay_paid_through ON public.shops
FOR EACH ROW EXECUTE FUNCTION public.protect_infinitepay_paid_cycle();

REVOKE ALL ON FUNCTION public.protect_infinitepay_paid_cycle() FROM PUBLIC, anon, authenticated;
