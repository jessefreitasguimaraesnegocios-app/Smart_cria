CREATE FUNCTION public.get_shop_private_registration(p_shop_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'cnpj_cpf', s.cnpj_cpf,
    'professionals', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', p.id, 'cpf_cnpj', p.cpf_cnpj, 'birth_date', p.birth_date))
      FROM public.professionals AS p WHERE p.shop_id = s.id
    ), '[]'::jsonb)
  )
  FROM public.shops AS s
  WHERE s.id = p_shop_id AND s.owner_id = (SELECT auth.uid());
$$;

CREATE FUNCTION public.get_own_profile_document()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.cpf_cnpj FROM public.profiles AS p WHERE p.id = (SELECT auth.uid());
$$;

REVOKE ALL ON FUNCTION public.get_shop_private_registration(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_own_profile_document() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_shop_private_registration(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_profile_document() TO authenticated;

-- Shops e professionals já usam permissões de leitura por coluna.
REVOKE SELECT (cnpj_cpf) ON public.shops FROM PUBLIC, anon, authenticated;
REVOKE SELECT (cpf_cnpj, birth_date) ON public.professionals FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (cpf_cnpj) ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, role, shop_id, professional_id, created_at, full_name, avatar_url, phone)
  ON public.profiles TO authenticated;
