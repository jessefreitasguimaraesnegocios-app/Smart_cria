# Smart Cria — agenda e loja para barbearias, salões e manicures

O Smart Cria usa React, Vite e Supabase. O cliente agenda serviços e compra produtos em `/`. Em `/parceiros`, o titular administra o endereço público, os serviços, a equipe e a vitrine. Em `/admin`, a plataforma gerencia estabelecimentos e mensalidades.

- [Guia de uso](SOBRE-O-APP.md) — horários, rotas no Google Maps, serviços personalizados e confirmação de exclusões.
- [InfinitePay](docs/INFINITEPAY.md) — ativação da loja, InfiniteTags por profissional e Lojinha, recebimentos e assinaturas.
- [Checklist de publicação](RELEASE_CHECKLIST.md) — validação por perfil e por destino de pagamento.

O plano padrão custa **R$ 169,99/mês**. O administrador pode definir um valor por estabelecimento. Depois de conferir o recebimento na InfinitePay, o administrador [confirma o pagamento e registra a validade do ciclo](./docs/INFINITEPAY.md#mensalidade-do-smart-cria).

## Começar no seu PC

**Precisa:** Node.js (recomendado 20+).

```bash
npm install
```

### Só o front (interface)

```bash
npm run dev:vite
```

Abre o Vite em `http://localhost:3000` — dá para navegar, mas **rotas `/api/*` não existem** nesse modo (o proxy `/api` aponta para a porta 3001).

### Front + API local (padrão)

Documentos do parceiro, onboarding, admin, pagamentos… tudo isso fala com **`/api/*`**. O comando principal sobe Vite + servidor Express da pasta `api/`:

```bash
npm run dev
```

Equivalente: `npm run dev:all`. Ou em dois terminais: `npm run dev:vite` e `npm run dev:api`.

Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` para o front. Na API, configure `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`. Mantenha o arquivo `.env` fora do Git e consulte [Chaves e secrets](SECRETS_AND_KEYS.md).

## Banco: migrations

Confira o projeto de destino e o [histórico de migrações](supabase/README.md) antes de publicar. Aplique as migrações em ordem, antes das funções e do aplicativo que usam os novos campos.

| Caminho | Quando usar |
|--------|--------------|
| `npm run db:push` | Projeto já linkado + login no CLI (`npx supabase login` → `npm run supabase:link`) |
| `npm run db:push:url` | Só connection string no `.env` (`SUPABASE_DB_URL`, pooler porta **6543**) |

Se o CLI der **403** no “login role”, adiciona `SUPABASE_DB_PASSWORD` (senha do banco no dashboard) no `.env`.
Detalhe fino: [access control Supabase](https://supabase.com/docs/guides/platform/access-control).

---

## Edge Functions (deploy)

Execute na raiz do projeto vinculado ao ambiente correto.

```bash
npm run supabase:functions-deploy
npx supabase functions deploy monthly-link
```

O primeiro comando publica três funções. O segundo publica `monthly-link` separadamente.

| Função | Responsabilidade |
| --- | --- |
| `create-shop` | Cadastra a loja e o titular. Recebe rua, número, bairro/cidade e CEP em campos separados. |
| `infinitepay-checkout` | Reserva o pedido ou horário, usa o destinatário definido no banco e verifica o pagamento. |
| `create-payment` | Endpoint legado. Responde HTTP 410 para versões antigas do aplicativo. |
| `monthly-link` | Gera o link de pagamento por ciclo da plataforma para a API de mensalidades. |

Veja [configuração de segredos](SECRETS_AND_KEYS.md) e [ativação da InfinitePay](docs/INFINITEPAY.md). O webhook Asaas foi desativado. Os documentos de provisionamento Asaas servem para manutenção de integrações legadas.

### Catálogo global de **produtos** (barbearia / salão / manicure)

Tabelas `product_catalog_categories` e `product_catalog_items` (migration `20260418150100_product_catalog_shared_bh.sql`): um item mestre compartilhado; cada loja grava em `products` com `catalog_item_id`, preço, estoque e foto próprios. Na personalização da loja, o parceiro escolhe itens do catálogo ou cria produto próprio.

### Salvamento no painel

O formulário compara os valores com a versão aberta para edição. Veja [como o painel salva mudanças](docs/MELHORIAS_EGRESS_E_PERFORMANCE.md#personalização-da-loja) e os testes em `lib/shopChanges.test.ts` e `views/ShopCustomization.test.tsx`.

## Qualidade e release

- `npm run lint` — TypeScript + ESLint
- `npm test` — Vitest
- `npm run build` — build de produção

Antes de soltar versão: **[RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md)**.

---

## Documentos irmãos

| Arquivo | Pra quê |
|---------|---------|
| [SOBRE-O-APP.md](./SOBRE-O-APP.md) | Visão de produto (cliente / parceiro / admin / staff) |
| [SECRETS_AND_KEYS.md](./SECRETS_AND_KEYS.md) | Onde colocar cada chave sem vazar |
| [ASAAS_PROVISIONER_ENV.md](./ASAAS_PROVISIONER_ENV.md) | Provisionador de subcontas (profissionais) |
| [docs/README.md](./docs/README.md) | Índice dos guias (webhook, egress, migração Supabase) |
| [supabase/README.md](./supabase/README.md) | Schema rápido (SQL Editor vs CLI) |

Para usar o Gemini no backend, consulte o [guia de configuração da chave](SECRETS_AND_KEYS.md#gemini).
