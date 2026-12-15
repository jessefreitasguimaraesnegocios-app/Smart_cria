# InfinitePay no Smart Cria

## Recebimento das vendas

Cada estabelecimento habilita o Checkout Integrado na própria conta InfinitePay. A InfiniteTag identifica quem recebe e a chave dessa mesma conta permite gerar links com pagamento único e prazo de 10 minutos. O estabelecimento acompanha os recebimentos e realiza estornos no painel InfinitePay.

1. Habilite `pg_cron` no projeto Supabase antes de aplicar a migration. O job `expire-infinitepay-checkouts` libera reservas e cancela pedidos pendentes depois do prazo do link, com dois minutos para a confirmação chegar.
2. No Supabase, cadastre a chave da loja em **Edge Functions → Secrets** com o nome `INFINITEPAY_SHOP_<UUID DA LOJA EM MAIÚSCULAS, SEM HÍFENS>`. Exemplo de nome: `INFINITEPAY_SHOP_AAAAAAAA111122223333BBBBBBBBBBBB`.
3. Vincule o ID da loja à InfiniteTag sem o prefixo `$` e ao nome do secret. A tabela guarda o nome, e o valor da chave fica nos secrets.

   ```sql
   insert into public.infinitepay_merchants (shop_id, handle, secret_name)
   values ('aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb', 'tag-da-loja', 'INFINITEPAY_SHOP_AAAAAAAA111122223333BBBBBBBBBBBB')
   on conflict (shop_id) do update
   set handle = excluded.handle, secret_name = excluded.secret_name;
   ```

4. No Supabase, defina o secret `INFINITEPAY_RETURN_URL` com o endereço HTTPS da aplicação e a rota `/pagamento/infinitepay`. Para produção, use `https://smart-cria.vercel.app/pagamento/infinitepay`.
5. Publique a Edge Function `infinitepay-checkout` usando o `verify_jwt = false` do `supabase/config.toml`. A criação e a consulta do cliente validam o usuário na função. O webhook público confirma cada transação com `payment_check` antes de alterar o pedido ou a agenda.
6. Para ativar em uma única loja, configure `VITE_INFINITEPAY_PILOT_SHOP_ID` com seu UUID e deixe `VITE_PAYMENT_PROVIDER` desativada. Use `VITE_PAYMENT_PROVIDER=infinitepay` somente depois de configurar todas as lojas que precisam aceitar pagamentos. Nessa modalidade, uma loja sem chave configurada não abre checkout.
7. Na virada de produção, publique a versão atualizada da Edge Function `create-payment` e configure `PAYMENT_PROVIDER=infinitepay` nos secrets do Supabase e nas variáveis de servidor da Vercel para impedir novas cobranças pelo Asaas em versões antigas do PWA.

Para uma loja ativada, a aba **Financeiro** mostra a assinatura e orienta a consultar recebimentos no painel InfinitePay. Na personalização, o lojista edita o preço cobrado diretamente. Repasse de taxas, provisionamento de carteiras da equipe e configuração de split pertencem ao fluxo Asaas das lojas em transição.

Pagamentos confirmados após o cancelamento da reserva ou sem estoque disponível ficam com `status = 'review'` em `infinitepay_checkouts`. Confira a transação na conta da loja e faça o estorno por lá se a venda não puder ser cumprida. Durante a migração, mantenha o webhook Asaas ativo para conciliar cobranças antigas. Para reverter a criação de novas cobranças, restaure as variáveis do frontend e do servidor. O webhook InfinitePay pode continuar conciliando links já emitidos.

## Mensalidade do Smart Cria

Crie um plano mensal em **Planos e Recorrências** na conta InfinitePay da plataforma. Configure o link em `VITE_PLATFORM_SUBSCRIPTION_CHECKOUT_URL` e, se houver um destino de gestão para assinantes ativos, em `VITE_PLATFORM_SUBSCRIPTION_MANAGE_URL`. Registre o pagamento depois de conferi-lo na InfinitePay usando o controle de assinatura ativa do painel administrativo. Revise a situação a cada ciclo, pois o Checkout Integrado não envia os eventos de assinatura dos planos.

Para lojas com recorrência no Asaas, alinhe o último vencimento antigo e o primeiro vencimento novo antes de desligar a cobrança anterior. Confira também o valor mensal exibido para a loja no administrativo.

[Documentação do Checkout Integrado](https://www.infinitepay.io/checkout-documentacao) · [Planos e Recorrências](https://ajuda.infinitepay.io/pt-BR/articles/9232324-como-automatizar-cobrancas-com-o-planos-e-recorrencias)
