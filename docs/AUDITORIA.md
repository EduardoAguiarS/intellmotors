# Quem fez e quando — desenho do registro de autoria

> Proposta para revisão antes do código. Pedido de 28/10/2026: em tudo do sistema, mostrar **data e hora de
> criação**, **data e hora da última alteração** e **quem fez** (qual pessoa, ou "sistema").

Situação: **aplicado e testado no painel** (`0040_autoria.sql`, 28/10/2026) · Criado em 28/10/2026

Teste de 28/10 (Playwright, superadmin): preço de variação alterado e devolvido → histórico "Eduardo · Variação Preto ·
Preço: R$ 100,00 → R$ 123,45" e a volta; salvar o produto sem mudar nada carimba "Alterado … por Eduardo" sem sujar o
histórico; configurações alteradas e devolvidas (2 linhas no histórico); pedido, cliente, loja, cupom e área mostram a
linha de autoria (registros antigos sem o "por"); celular sem rolagem lateral.
Compra de teste no site (28/10, cliente "Eduardo teste", cartão aprovado na hora, pedido #562567): "Criado … por
Cliente: Eduardo teste · Alterado … por Cliente: Eduardo teste" — certo, porque o cartão aprovado na hora é confirmado
dentro da própria compra do cliente.
Compra com Pix no site publicado (28/10, pedido #649167, conta que também é da equipe): pedido e pagamento com o horário
certo; o Pix foi confirmado em segundos pela própria página do cliente (a consulta de reforço a cada 15 s), antes do
aviso do Mercado Pago, então aparece o nome de quem comprou, não "Sistema" — correto. Ajuste: quando quem age pelo
site é da equipe, a linha mostra "Nome (pelo site)", para não parecer ação feita no painel.
**Falta ver acontecer:** "Sistema · Mercado Pago" (só aparece quando a confirmação chega depois: Pix, pelo aviso do
Mercado Pago ou pela verificação automática) e "Sistema · rotina de expirar pedidos" (pedido não pago que vence).
Os dois podem ser conferidos no primeiro Pix e no primeiro pedido expirado de verdade.

Decisão (28/10): **opção A em todas as tabelas + B onde mexe com dinheiro, estoque ou acesso** (seção 4).

### Como ficou

| Parte | Onde |
|---|---|
| Carimbo (A) em 26 tabelas: criação e última alteração, com quem e por onde | gatilho `zz_stamp` (`stamp_row()`), colunas `created_at/by/via` e `updated_at/by/via` |
| Histórico completo (B): produtos e variações, cupons e lojas do cupom, configurações, áreas, lojas, equipe, lojas de cada pessoa, cargos, permissões e convites | tabela `change_log`, gatilho `zz_log_change` (`log_change()`) |
| Quem fez, no servidor do site | `createServiceClient()` envia `x-actor` (pessoa logada, conferida no Supabase) e `x-actor-via` (painel/site) em toda gravação |
| Quem fez, no Mercado Pago | `adminClient({ via, actor })` nas Edge Functions: `mercado_pago`, `mp_verificacao`, `site` |
| Rotina de expirar pedidos | o agendamento passa a marcar `app.via = rotina_expirar` |
| Telas | linha “🕓 Criado em … por … · Alterado em … por …” em pedido, produto, cupom, área, loja, configurações, chamado e ficha do cliente; “Histórico de alterações” (abre ao tocar) em produto, cupom, área, loja, configurações e equipe. Componentes em `src/components/admin/authorship.tsx`, regras em `src/lib/authorship.ts` |

Não entram no carimbo (registros que nunca são editados ou são técnicos, e já têm data e autor próprios):
`audit_log`, `inventory_movements`, `payment_events`, `notifications`, `staff_notifications`, `push_subscriptions`,
`carts`, `cart_items`, `order_items`, `coupon_redemptions`, `newsletter_subscribers`.

**Regra daqui em diante:** tabela nova de cadastro entra na lista do carimbo (`zz_stamp`); se mexe com dinheiro,
estoque ou acesso, ganha também o `zz_log_change`.

---

## 1. O que existe hoje

| Já tem | Falta |
|---|---|
| `created_at` (data de criação) na maioria das tabelas | `created_at` em algumas tabelas de apoio |
| `updated_at` em poucas tabelas (ex.: lojas, estoque por loja) | `updated_at` na maioria |
| `audit_log`: registro das ações importantes (liberar venda, cancelar pedido, ajustar estoque, equipe), com quem fez | **quem criou / quem alterou** gravado no próprio registro |
| `inventory_movements.actor`: quem movimentou o estoque | o mesmo para produtos, cupons, áreas, lojas, configurações… |

---

## 2. A ideia

Cada registro importante passa a ter quatro informações, preenchidas **pelo próprio banco** (ninguém precisa
lembrar de gravar, e não dá para burlar pela tela):

| Campo | O que guarda |
|---|---|
| `created_at` | data e hora em que foi criado |
| `created_by` | quem criou |
| `updated_at` | data e hora da última alteração |
| `updated_by` | quem fez a última alteração |

**"Quem"** é sempre uma destas respostas, e a tela mostra em português:

| Situação | Aparece como |
|---|---|
| Pessoa da equipe pelo painel | o nome dela (ex.: "Eduardo") |
| Cliente pelo site (pedido, chamado, avise-me) | "Cliente: Maria Souza" |
| Rotina automática (expirar pedidos, verificação do Mercado Pago) | "Sistema · expirar pedidos" |
| Aviso do Mercado Pago | "Sistema · Mercado Pago" |

### Como o banco sabe quem foi

- **Pessoa logada usando o banco direto** (telas que respeitam as regras de acesso): o banco já sabe quem é.
- **Ações do painel que usam a chave de serviço** (a maioria das ações de gravação): hoje o banco enxerga essas
  ações como "sistema". O site passa a enviar junto, em toda gravação, quem é a pessoa logada. Esse aviso só é
  aceito vindo do servidor (a chave de serviço nunca vai para o navegador), então não dá para ser falsificado
  pelo cliente.
- **Rotinas e Mercado Pago**: marcam a si mesmos como "Sistema · nome da rotina".

---

## 3. Onde aparece

- **Telas de detalhe e edição** (pedido, produto, cupom, área, loja, chamado, cliente, pessoa da equipe,
  configurações): uma linha discreta no rodapé do cartão:
  `Criado em 22/10/2026 15:19 por Eduardo · Alterado em 28/10/2026 07:12 por Maria`
- **Listas**: coluna ou linha pequena "Alterado em … por …" onde fizer sentido (produtos, cupons, áreas).
- **Estoque e pedidos** já têm histórico próprio; ganham o "por quem" onde ainda falta (ex.: "Sistema · Mercado
  Pago" quando o pagamento é confirmado sozinho).

---

## 4. Decisão em aberto

**Só a última alteração ou o histórico completo?**

| Opção | O que mostra | Custo |
|---|---|---|
| A. Última alteração | Quem criou e quem alterou por último, com data e hora | Menor: 4 campos por tabela |
| B. Histórico completo | A + a lista de todas as mudanças de cada registro, com o antes e o depois de cada campo (ex.: "Preço: R$ 4.490 → R$ 4.290, por Maria, 28/10 07:12") | Maior: uma tabela de histórico que cresce sempre; tela "Histórico" em cada registro |

Recomendação: **A em todas as tabelas + B só onde dinheiro ou estoque mudam** (produtos/preços, cupons,
configurações de pagamento, áreas e fretes, lojas, equipe e cargos). Pedidos e estoque já têm histórico.

---

## 5. Fases

1. **Banco:** campos e gatilhos em todas as tabelas; identificação de quem fez nas ações do painel, nas rotinas e
   no Mercado Pago. Registros antigos ficam com "quem" vazio ("antes do registro de autoria").
2. **Telas:** a linha "Criado em … · Alterado em …" nas telas de detalhe e edição, e nas listas principais.
3. **Histórico completo** (se escolhido): tela "Histórico" nos registros da recomendação acima.

## 6. Testes

- [ ] Editar um produto pelo painel → "Alterado … por (meu nome)".
- [ ] Pedido pago pelo Pix → "Sistema · Mercado Pago".
- [ ] Pedido expirado → "Sistema · expirar pedidos".
- [ ] Cliente abre chamado → "Cliente: (nome)".
- [ ] Ninguém consegue gravar outro nome como autor mexendo no navegador.
