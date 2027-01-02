BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('68af0000-0000-4000-8000-000000000001', 'tenant-check-a@example.invalid'),
  ('68af0000-0000-4000-8000-000000000002', 'tenant-check-b@example.invalid'),
  ('68af0000-0000-4000-8000-000000000003', 'tenant-check-client-a@example.invalid'),
  ('68af0000-0000-4000-8000-000000000004', 'tenant-check-client-b@example.invalid'),
  ('68af0000-0000-4000-8000-000000000005', 'tenant-check-staff-a@example.invalid'),
  ('68af0000-0000-4000-8000-000000000006', 'tenant-check-staff-b@example.invalid');

INSERT INTO public.shops (id, owner_id, name, type) VALUES
  ('68af0000-0000-4000-8000-000000000011', '68af0000-0000-4000-8000-000000000001', 'Teste isolamento A', 'BARBER'),
  ('68af0000-0000-4000-8000-000000000012', '68af0000-0000-4000-8000-000000000002', 'Teste isolamento B', 'BARBER');

INSERT INTO public.professionals (id, shop_id, user_id, name, cpf_cnpj, birth_date) VALUES
  ('68af0000-0000-4000-8000-000000000021', '68af0000-0000-4000-8000-000000000011', '68af0000-0000-4000-8000-000000000005', 'Equipe teste A', '00000000000', '2000-01-01'),
  ('68af0000-0000-4000-8000-000000000022', '68af0000-0000-4000-8000-000000000012', '68af0000-0000-4000-8000-000000000006', 'Equipe teste B', '00000000000', '2000-01-01');

UPDATE public.profiles AS p SET role = 'profissional', shop_id = pr.shop_id, professional_id = pr.id
FROM public.professionals AS pr
WHERE pr.user_id = p.id AND pr.id IN ('68af0000-0000-4000-8000-000000000021', '68af0000-0000-4000-8000-000000000022');

UPDATE public.profiles SET cpf_cnpj = '00000000000' WHERE id = '68af0000-0000-4000-8000-000000000003';

INSERT INTO public.appointments (client_id, shop_id, professional_id, date, time, status, amount) VALUES
  ('68af0000-0000-4000-8000-000000000003', '68af0000-0000-4000-8000-000000000011', '68af0000-0000-4000-8000-000000000021', current_date + 7, '10:00', 'PENDING', 50),
  ('68af0000-0000-4000-8000-000000000004', '68af0000-0000-4000-8000-000000000012', '68af0000-0000-4000-8000-000000000022', current_date + 7, '10:00', 'PENDING', 50);

INSERT INTO public.orders (client_id, shop_id, total, status) VALUES
  ('68af0000-0000-4000-8000-000000000003', '68af0000-0000-4000-8000-000000000011', 50, 'PAID'),
  ('68af0000-0000-4000-8000-000000000004', '68af0000-0000-4000-8000-000000000012', 50, 'PAID');

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  suffix integer;
  owner_id uuid;
  own_shop uuid;
  other_shop uuid;
  own_client uuid;
  other_client uuid;
  affected integer;
BEGIN
  FOR suffix IN 1..2 LOOP
    owner_id := ('68af0000-0000-4000-8000-00000000000' || suffix)::uuid;
    own_shop := ('68af0000-0000-4000-8000-00000000001' || suffix)::uuid;
    other_shop := ('68af0000-0000-4000-8000-00000000001' || (3 - suffix))::uuid;
    own_client := ('68af0000-0000-4000-8000-00000000000' || (suffix + 2))::uuid;
    other_client := ('68af0000-0000-4000-8000-00000000000' || (5 - suffix))::uuid;
    PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);

    IF (SELECT count(*) FROM public.appointments WHERE shop_id = own_shop) <> 1
       OR (SELECT count(*) FROM public.orders WHERE shop_id = own_shop) <> 1
       OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = own_client)
       OR EXISTS (SELECT 1 FROM public.appointments WHERE shop_id = other_shop)
       OR EXISTS (SELECT 1 FROM public.orders WHERE shop_id = other_shop)
       OR EXISTS (SELECT 1 FROM public.profiles WHERE id = other_client) THEN
      RAISE EXCEPTION 'Falha no isolamento de leitura da loja %', suffix;
    END IF;

    UPDATE public.appointments SET time = '11:00' WHERE shop_id = other_shop;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 0 THEN RAISE EXCEPTION 'A agenda de outra loja foi alterada'; END IF;

    UPDATE public.shops SET description = 'Teste de isolamento' WHERE id = other_shop;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 0 THEN RAISE EXCEPTION 'O estabelecimento de outra loja foi alterado'; END IF;

    UPDATE public.appointments SET time = '11:00' WHERE shop_id = own_shop;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION 'Reagendamento da própria loja falhou'; END IF;

    UPDATE public.profiles SET full_name = 'Teste de isolamento' WHERE id = owner_id;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION 'Edição do próprio perfil falhou'; END IF;

    IF jsonb_array_length(public.get_shop_private_registration(own_shop)->'professionals') IS DISTINCT FROM 1
       OR public.get_shop_private_registration(other_shop) IS NOT NULL THEN
      RAISE EXCEPTION 'Falha no acesso de titular aos documentos da loja %', suffix;
    END IF;

    PERFORM set_config('request.jwt.claim.sub', '68af0000-0000-4000-8000-00000000000' || (suffix + 4), true);
    IF (SELECT count(*) FROM public.appointments WHERE shop_id = own_shop) <> 1
       OR (SELECT count(*) FROM public.orders WHERE shop_id = own_shop) <> 1
       OR EXISTS (SELECT 1 FROM public.appointments WHERE shop_id = other_shop)
       OR EXISTS (SELECT 1 FROM public.orders WHERE shop_id = other_shop)
       OR EXISTS (SELECT 1 FROM public.profiles WHERE id = other_client)
       OR public.get_shop_private_registration(own_shop) IS NOT NULL
       OR public.get_shop_private_registration(other_shop) IS NOT NULL THEN
      RAISE EXCEPTION 'Falha no isolamento de leitura do funcionário %', suffix;
    END IF;

    UPDATE public.appointments SET time = '12:00' WHERE shop_id = other_shop;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 0 THEN RAISE EXCEPTION 'Funcionário alterou outra agenda'; END IF;

    UPDATE public.orders SET status = 'DELIVERED' WHERE shop_id = other_shop;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 0 THEN RAISE EXCEPTION 'Funcionário alterou pedido de outra loja'; END IF;

    UPDATE public.orders SET status = 'DELIVERED' WHERE shop_id = own_shop;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION 'Funcionário não pôde registrar a retirada na própria loja'; END IF;

    UPDATE public.appointments SET time = '12:00' WHERE shop_id = own_shop;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION 'Funcionário não pôde reagendar atendimento próprio'; END IF;

    UPDATE public.shops SET description = 'Teste funcionário' WHERE id = own_shop;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 0 THEN RAISE EXCEPTION 'Funcionário alterou cadastro da loja'; END IF;
  END LOOP;

  PERFORM set_config('request.jwt.claim.sub', '68af0000-0000-4000-8000-000000000003', true);
  IF public.get_own_profile_document() IS DISTINCT FROM '00000000000' THEN
    RAISE EXCEPTION 'Cliente não pôde consultar o próprio documento';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', '68af0000-0000-4000-8000-000000000004', true);
  IF public.get_own_profile_document() IS NOT NULL THEN
    RAISE EXCEPTION 'Cliente recebeu um documento que não é seu';
  END IF;

  IF has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'shop_id', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'professional_id', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.appointments', 'client_id', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.orders', 'client_id', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.professionals', 'cpf_cnpj', 'SELECT')
     OR has_column_privilege('authenticated', 'public.professionals', 'birth_date', 'SELECT')
     OR has_column_privilege('authenticated', 'public.shops', 'cnpj_cpf', 'SELECT')
     OR has_column_privilege('authenticated', 'public.profiles', 'cpf_cnpj', 'SELECT')
     OR has_column_privilege('anon', 'public.professionals', 'cpf_cnpj', 'SELECT')
     OR has_column_privilege('anon', 'public.professionals', 'birth_date', 'SELECT')
     OR has_column_privilege('anon', 'public.shops', 'cnpj_cpf', 'SELECT')
     OR has_function_privilege('anon', 'public.get_shop_private_registration(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Vínculos internos ainda são editáveis pelo navegador';
  END IF;
END;
$$;

ROLLBACK;

SELECT 'Isolamento de titulares e funcionários de duas lojas verificado' AS resultado;
