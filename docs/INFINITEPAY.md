# InfinitePay no Smart Cria

## Recebimento das vendas

Ao gerar um novo link de agendamento ou pedido, a função envia à InfinitePay o nome, o e-mail e o celular disponíveis na conta do cliente autenticado. O Checkout Integrado preenche esses campos na etapa **Contato**. O cliente confere os dados, completa os campos em branco e segue a verificação da InfinitePay. Links já emitidos conservam a configuração original.

Cada estabelecimento habilita o Checkout Integrado na própria conta InfinitePay. A InfiniteTag identifica quem recebe e a chave dessa mesma conta permite gerar links com pagamento único e prazo de 10 minutos. O estabelecimento acompanha os recebimentos e realiza estornos no painel InfinitePay.

1. Habilite `pg_cron` no projeto Supabase antes de aplicar a migration. O job `expire-infinitepay-checkouts` libera reservas e cancela pedidos pendentes depois do prazo da reserva, com dois minutos para a confirmação chegar.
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
6. Para ativar em uma única loja, configure `VITE_INFINITEPAY_PILOT_SHOP_ID` com seu UUID e deixe `VITE_PAYMENT_PROVIDER` desativada. Use `VITE_PAYMENT_PROVIDER=infinitepay` somente depois de configurar todas as lojas que precisam aceitar pagamentos. Se houver uma conta padrão cadastrada e a chave indicada estiver ausente, o checkout fica indisponível.
7. Na virada de produção, publique a versão atualizada da Edge Function `create-payment`. O endpoint antigo devolve HTTP 410 para clientes com versões antigas do PWA. A Vercel aplica o mesmo comportamento à rota `/api/payments/create`.

Para uma loja ativada, a aba **Financeiro** mostra a assinatura e orienta a consultar recebimentos no painel InfinitePay. Na personalização, o lojista edita o preço cobrado diretamente. Repasse de taxas, provisionamento de carteiras da equipe e configuração de split pertencem ao fluxo Asaas das lojas em transição.

Pagamentos confirmados após o cancelamento da reserva ou sem estoque disponível ficam com `status = 'review'` em `infinitepay_checkouts`. Confira a transação na conta que recebeu o pagamento e faça o estorno por lá se a venda não puder ser cumprida. Novas cobranças usam a InfinitePay e cada loja precisa ter a própria conta vinculada.

O webhook Asaas foi desativado. As reservas pendentes do Asaas foram canceladas no Smart Cria e os recibos históricos ficam no schema privado `payment_archive`.

## Destino dos pagamentos

Em **Personalizar**, informe a InfiniteTag pública com ou sem `$`. Confira a conta antes de salvar. O painel valida o formato e pede confirmação da mudança, mas não verifica a titularidade da conta.

| Compra | Campo no painel | Destino se o campo estiver vazio |
| --- | --- | --- |
| Serviço e gorjeta | Equipe → InfiniteTag do profissional selecionado | Conta padrão da loja |
| Todos os produtos do pedido | Lojinha & Estoque → InfiniteTag da Lojinha | Conta padrão da loja |

A migração [20261217010000](../supabase/migrations/20261217010000_infinitepay_destinations.sql) acrescenta `professionals.infinite_tag` e `shops.store_infinite_tag`. A função `reserve_infinitepay_checkout` determina o destinatário no banco e grava `infinitepay_checkouts.handle`. Uma nova tentativa com a mesma reserva mantém o destino original. A mudança vale para novas reservas. A mensalidade da plataforma segue um fluxo separado.

**Prazo e pagamento repetido.** Quando o destinatário coincide com a conta padrão cadastrada, a função usa a chave dessa conta e solicita pagamento único com vencimento. Para uma tag diferente, envia apenas o identificador do recebedor, sem a chave da loja e sem as opções de vencimento e pagamento único. O link pode continuar aceitando pagamentos após a expiração da reserva. Oriente o cliente a pagar uma única vez dentro do prazo. Em caso de dúvida, confira a conta recebedora antes de emitir outro link.

## Mensalidade do Smart Cria

O plano padrão continua na conta InfinitePay da plataforma em **Planos e Recorrências**. Configure o [link do plano Smart Cria](https://invoice.infinitepay.io/plans/jesse-freitas-83o/H2fHLDUoce) em `VITE_PLATFORM_SUBSCRIPTION_CHECKOUT_URL` e o valor de **R$ 169,99/mês** em `VITE_PLATFORM_SUBSCRIPTION_AMOUNT=169.99`. Ao alterar o preço do plano, atualize essa variável no mesmo ambiente e publique novamente o frontend.

1. O parceiro abre **Financeiro → Assinatura da plataforma → Pagar pela InfinitePay**.
2. Após o pagamento, o administrador confere o recebimento na conta InfinitePay da plataforma e identifica o estabelecimento correspondente.
3. No painel administrativo, abra a edição da loja, clique em **Confirmar pagamento** e informe o último dia coberto pelo pagamento no formato `AAAA-MM-DD`. Repita a confirmação a cada renovação.

A API pública do Checkout Integrado não envia os eventos desse plano recorrente. A confirmação no admin grava a data em `shops.infinitepay_paid_through` e ativa a assinatura. A coluna foi criada pela migration `20261216020000_infinitepay_paid_cycle.sql` e é protegida contra gravação direta pelo cliente.

Para uma loja com acesso liberado, o cartão mostra **Aguardando pagamento** até a primeira confirmação, **Ativa** e **Em dia** até o último dia do ciclo pago, inclusive, e **Pagamento em atraso** a partir do dia seguinte. O cálculo usa a data de São Paulo. Liberar o acesso pelo admin, por si só, não confirma a mensalidade. O fim do ciclo altera o aviso no cartão, enquanto o bloqueio de acesso segue os controles de assinatura existentes.

[Documentação do Checkout Integrado](https://www.infinitepay.io/checkout-documentacao) · [Planos e Recorrências](https://ajuda.infinitepay.io/pt-BR/articles/9232324-como-automatizar-cobrancas-com-o-planos-e-recorrencias)


### Preço por estabelecimento

Antes de publicar, aplique a migração `20261216200000_shop_monthly_checkout.sql`, publique as funções Supabase `monthly-link` e `create-shop` e faça o deploy do aplicativo. A função monthly-link usa o segredo da conta da plataforma no Supabase. Ao trocar de chave, atualize também a verificação de identificação na função. Nunca coloque a chave em variáveis VITE. A migração mantém as lojas existentes no plano padrão, sem transformar valores antigos de referência em cobranças.

Em **Admin → Lista de Parceiros**, altere o valor e clique em **Salvar** na linha da loja. Em **Editar**, escolha como receber.

- **Plano padrão** usa o valor e o link globais. Selecionar essa opção restaura o preço padrão.
- **Pagamento manual por ciclo** é a opção inicial ao alterar o preço padrão. O titular abre **Financeiro → Pagar mensalidade** para gerar um link de pagamento único. O servidor confere titular, preço e ciclo. O link continua válido por até 15 minutos, inclusive após um reajuste. Aguarde o prazo antes de emitir outro. Confira o recebimento e confirme o ciclo no Admin. A confirmação é manual, portanto oriente o titular a não pagar novamente enquanto aguarda.
- **Plano Mensal** usa o link individual de Planos e Recorrências. Crie ou ajuste a cobrança na InfinitePay e confira se o preço corresponde ao informado no Smart Cria. Alterar o link ou o preço no painel não cancela nem reajusta um contrato ativo. Verifique a recorrência anterior antes de trocar de modalidade para evitar cobranças em duplicidade.

Referências da InfinitePay para [gerar links de pagamento](https://ajuda.infinitepay.io/pt-BR/articles/10766888-como-usar-o-checkout-integrado-da-infinitepay) e [editar recorrências](https://ajuda.infinitepay.io/pt-BR/articles/15552308-como-editar-cobrancas-recorrentes-em-planos-e-assinaturas).
