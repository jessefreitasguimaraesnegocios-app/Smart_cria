# Checklist de release

Checklist curto antes de soltar **homologação** ou **produção**. Marca os itens e segue o jogo.

---

## Banco

- [ ] Migrations aplicadas no ambiente certo (`npm run db:push`, `npx supabase db push` ou fluxo do time).
- [ ] Nada pendente em `supabase/migrations/` que ainda não tenha ido pro banco alvo.

---

## Testes manuais por perfil

- [ ] **Cliente** — login/cadastro na home, lista lojas, abre uma loja, pelo menos navega agendar/comprar sem erro gritante no console.
- [ ] **Parceiro** — “Sou parceiro”, dashboard carrega, agenda e pedidos fazem sentido.
- [ ] **Admin** — entrou como admin, abriu `/admin`, lista de lojas e ações principais ok.
- [ ] **Staff** — login de funcionário: vê só o que deve (sem painel de dono onde não pode), agenda coerente.

---

## Pipeline local (ou CI)

- [ ] `npm run lint` limpo (ou só warning que o time já aceitou).
- [ ] `npm test` passando.
- [ ] `npm run build` sem erro.

---

## Personalização e catálogo

- [ ] Cadastrar uma loja de teste com CEP e número. Conferir se o bairro e o CEP aparecem uma vez. Mudar o endereço em Perfil & Visual e conferir a rota pública no celular e no computador.
- [ ] Conferir foto, ícone da aba e contraste da opção selecionada no modo escuro.
- [ ] Verificar se **+ Novo serviço** aparece primeiro. Criar um serviço, ajustar preço e duração, salvar e reabrir. Testar nome repetido, cancelar a exclusão e confirmar a remoção de um item de teste.
- [ ] Usar funcionários de teste com nomes iguais. Conferir bloqueio de nome incorreto, desfazer e salvar a exclusão de apenas um cadastro.
- [ ] Conferir os limites de duas horas para cancelados e de 24 horas para ausências, inclusive com pagamento.

## InfinitePay

- [ ] Conferir as [funções publicadas](README.md#edge-functions-deploy), incluindo o deploy separado de `monthly-link`.
- [ ] Em homologação, validar a conta padrão, a tag do profissional com gorjeta e a tag da Lojinha. Alterar uma tag e verificar que o destino da reserva anterior permanece igual.
- [ ] Verificar o prazo interno da reserva, a confirmação por webhook e a revisão de pagamentos tardios. Não reutilizar links pagos.
- [ ] Conferir plano padrão, pagamento por ciclo e Plano Mensal em lojas de teste distintas. Validar preço, titular e validade após confirmação.
