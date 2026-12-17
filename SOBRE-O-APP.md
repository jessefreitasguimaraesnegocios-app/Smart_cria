# Smart Cria — guia de uso

O Smart Cria reúne a agenda e a vitrine de barbearias, salões e profissionais de manicure. Cada estabelecimento mantém seus serviços, equipe, produtos e dados públicos.

## Cliente · `/`

O visitante pode consultar o catálogo. Para agendar ou comprar, entre na sua conta. Na página da loja, toque no endereço para abrir a rota no Google Maps. Se o endereço estiver vazio, marcado como “A definir” ou contiver apenas o CEP, o Maps busca o nome do estabelecimento. Confira o resultado antes de iniciar o trajeto.

### Meus Agendamentos

| Situação | Até quando aparece |
| --- | --- |
| Cancelado | Duas horas após o cancelamento. Registros sem data de cancelamento ficam ocultos. |
| Pago ou pendente, sem conclusão | A partir do horário marcado, aparece o aviso de não comparecimento. O item sai da lista 24 horas após o horário marcado, mesmo se já foi pago. |
| Concluído | Até o fim do dia do serviço no horário de Brasília. |

Essas regras controlam a exibição na lista do cliente. Ocultar um item não apaga o histórico nem gera estorno.

## Titular · `/parceiros`

### Personalizar

- **Perfil & Visual** — edite nome, descrição, fotos e cores. Em **Endereço da loja**, inclua rua, número, bairro, cidade, UF e CEP. Confira a rota no Google Maps e salve. A página pública passa a usar o endereço atualizado. A barra lateral usa a foto da loja quando disponível.
- **Serviços** — **+ Novo serviço** é sempre a primeira opção. Digite um nome ou escolha um serviço pronto, clique em **Adicionar**, ajuste preço, duração e descrição e clique em **Salvar Serviços**. Nomes repetidos são bloqueados. A lixeira pede confirmação com o nome do serviço. Cancelar mantém o item. Confirmar retira o item da lista de edição e salvar efetiva a exclusão.
- **Equipe** — configure os dados e o acesso de cada profissional. Para excluir um cadastro, digite o nome salvo, inclusive os acentos. É possível desfazer antes de salvar. A confirmação vale apenas para o cadastro selecionado, inclusive quando há homônimos.
- **Lojinha & Estoque** — escolha produtos do catálogo ou crie itens próprios. Defina fotos, preços e estoque da loja.

### Recebimentos e assinatura

Com a InfinitePay habilitada, a tag do profissional recebe o serviço e a gorjeta. A tag da Lojinha recebe os pedidos de produtos. Campos vazios usam a conta padrão configurada para a loja. Confira as [regras de destino dos pagamentos](docs/INFINITEPAY.md#destino-dos-pagamentos) antes de alterar uma tag.

Em **Financeiro**, consulte o plano e a situação da mensalidade. Se já pagou e ainda vê “Aguardando pagamento”, solicite a conferência ao administrador antes de pagar novamente.

## Funcionário · `/parceiros`

Use o acesso vinculado ao seu cadastro pela loja. A agenda pode mostrar apenas os seus atendimentos. A personalização da loja fica com o titular.

## Administrador · `/admin`

Entre pelo portal de parceiros com um perfil `admin`. Em **Novo Parceiro**, informe o CEP, confira a rua e o bairro/cidade e preencha **Número** separadamente. O campo aceita valores como `123A` ou `S/N`. O formulário não acrescenta o CEP à linha da rua.

Na lista de parceiros, filtre as lojas e salve o preço na linha do estabelecimento escolhido. Confira a [modalidade de cobrança](docs/INFINITEPAY.md#preço-por-estabelecimento) e a recorrência anterior. Após verificar o recebimento, confirme o ciclo pago no painel.

[Instalação e publicação](README.md) · [Guias técnicos](docs/README.md)
