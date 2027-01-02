-- O perfil é criado pelo gatilho de auth e os vínculos são gerenciados pelo backend.
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
REVOKE INSERT, UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, role, shop_id, professional_id), UPDATE (id, role, shop_id, professional_id)
  ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (full_name, avatar_url, cpf_cnpj, phone) ON public.profiles TO authenticated;

-- A agenda e a retirada usam um conjunto limitado de campos no painel.
REVOKE UPDATE ON public.appointments, public.orders FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (id, client_id, shop_id, service_id, professional_id, amount)
  ON public.appointments FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (id, client_id, shop_id, items, total)
  ON public.orders FROM PUBLIC, anon, authenticated;
GRANT UPDATE (status, date, time) ON public.appointments TO authenticated;
GRANT UPDATE (status, handed_over_at, handed_over_by_user_id, handed_over_by_label, handed_over_items_snapshot)
  ON public.orders TO authenticated;

-- A conta de cada profissional é vinculada pelo fluxo de criação de acesso da equipe.
CREATE FUNCTION public.protect_professional_login_link()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.user_id IS NOT NULL THEN
        RAISE EXCEPTION 'O vínculo de login da equipe é gerenciado pelo servidor.' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'O vínculo de login da equipe é gerenciado pelo servidor.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER professionals_protect_login_link
BEFORE INSERT OR UPDATE OF user_id ON public.professionals
FOR EACH ROW EXECUTE FUNCTION public.protect_professional_login_link();

REVOKE ALL ON FUNCTION public.protect_professional_login_link() FROM PUBLIC, anon, authenticated;
