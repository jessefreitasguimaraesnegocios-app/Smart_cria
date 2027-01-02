-- A leitura da tabela inteira prevalece sobre REVOKE em colunas individuais.
-- Preserve as permissões de catálogo, concedendo leitura apenas das colunas permitidas.
DO $$
DECLARE
  relation_name text;
  grantee text;
  safe_columns text;
  secret_columns text;
  catalog_roles text[];
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['shops', 'professionals'] LOOP
    SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum)
             FILTER (WHERE attname NOT IN ('asaas_api_key', 'asaas_api_key_prod', 'asaas_api_key_sandbox')),
           string_agg(quote_ident(attname), ', ' ORDER BY attnum)
             FILTER (WHERE attname IN ('asaas_api_key', 'asaas_api_key_prod', 'asaas_api_key_sandbox'))
    INTO safe_columns, secret_columns
    FROM pg_attribute
    WHERE attrelid = format('public.%I', relation_name)::regclass AND attnum > 0 AND NOT attisdropped;

    catalog_roles := ARRAY[]::text[];
    FOREACH grantee IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF has_table_privilege(grantee, format('public.%I', relation_name), 'SELECT') THEN
        catalog_roles := array_append(catalog_roles, grantee);
      END IF;
    END LOOP;

    EXECUTE format('REVOKE SELECT ON public.%I FROM PUBLIC, anon, authenticated', relation_name);
    IF secret_columns IS NOT NULL THEN
      EXECUTE format('REVOKE SELECT (%s) ON public.%I FROM PUBLIC, anon, authenticated', secret_columns, relation_name);
    END IF;
    FOREACH grantee IN ARRAY catalog_roles LOOP
      EXECUTE format('GRANT SELECT (%s) ON public.%I TO %I', safe_columns, relation_name, grantee);
    END LOOP;
  END LOOP;
END;
$$;
