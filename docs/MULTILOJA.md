# Multiloja — desenho do sistema

> Proposta para a Intell Solar & Motors vender por **várias lojas em cidades diferentes**, cada uma com
> estoque, contato e endereço próprios, num site e num painel só.
> Escrita para revisão antes do código. Linguagem simples; a parte técnica fica no fim (seção 9).

Situação: **fase 1 em construção** · Criado em 27/10/2026

### Andamento da fase 1

| Etapa | O que é | Situação |
|---|---|---|
| 1. Base no banco | Lojas, Loja 1, `store_id` em pedidos/áreas/chamados/etc., acesso por loja e cupons por loja preparados. **Não muda comportamento.** | ✅ Aplicada e conferida (1 loja, 16/16 pedidos) |
| 2. Estoque por loja | `store_stock` + funções de reserva, pagamento, devolução, cancelamento e venda manual por loja; total da variação = soma das lojas (com trava) | ✅ Aplicada (`0031`) · correção das saídas de estoque em `0039` · testada no regressivo de 28/10 |
| 3. Painel | 3a Tela Lojas · 3b seletor de loja · 3c equipe por loja (também no convite) · 3d Pedidos/Estoque/Áreas/Chamados/venda manual por loja, regras no banco e push por loja | 3a ✅ (`/admin/lojas`) · 3b ✅ (seletor + Pedidos + Áreas por loja, `0034`) · 3c ✅ (equipe e convite por loja, `0035`) · 3d-1 ✅ (regra no banco, `0036`+`0037`) · 3d-2 ✅ (estoque e venda manual por loja, `0038`, regressivo 28/10) · 3d-3 ✅ (painel inicial, liberações, clientes; pedido e produtos com a loja) · 3d-4 ✅ (avisos push por loja, `0041` aplicada; conferido 28/10 com o Vendedor da Bataguassu) — **fase 3 concluída** |
| 4. Site | 4a base: lojas lidas do banco, contato (WhatsApp/endereço/horário) vindo da loja, "Vende pelo site" (`stores.online`), loja preferida do cliente · 4b "Sua loja" no topo + estoque, carrinho e checkout da loja escolhida (as três situações de entrega) · 4c avise-me e avisos de estoque por loja, chamado e liberação para a loja escolhida, cupons por loja | 4a ✅ (`0042` aplicada; conferida 28/10) · 4b ✅ (`0043` aplicada; testada 28/10) · 4c ✅ (`0044` aplicada; testada 28/10) — **multiloja completo** |
| 5. Fase 3 | 5a transferência de estoque entre lojas (na hora) · 5b página de cada loja (`/lojas/[cidade]`) | 5a ✅ (`0045` aplicada 21/11; testada 21/11) · 5b ✅ (sem migration; testada 21/11) |

Notas para as próximas etapas:
- Etapa 2: o avise-me hoje não deixa o mesmo e-mail pedir aviso da mesma variação duas vezes; com lojas,
  a regra passa a ser por loja (mesmo e-mail pode pedir em Venceslau e em Assis). → fica para a etapa 4,
  junto com o avise-me por loja no site.
- ~~Etapa 2 manteve `product_variants.stock/reserved` como total da rede.~~ **Desde a 0038 (3d-2),
  `product_variants.stock/reserved` espelham a LOJA PRINCIPAL** (a que vende pelo site até a etapa 4), para o
  site não mostrar "em estoque" algo que só outra loja tem. O total da rede aparece em Estoque → "Todas as
  lojas" (soma de `store_stock`). Na etapa 4 o site passa a ler o estoque da loja escolhida, e os avisos de
  estoque (push e avise-me) passam a ser por loja.
- Cupons por loja (`coupon_stores`) passam a valer na etapa 4, quando o cálculo do checkout (`checkout_calc`)
  receber a loja.
- Etapa 3: tela de Estoque e ajuste por contagem passam a trabalhar na loja selecionada (hoje usam o total).
- 3b: o checkout procura CEP só nas áreas da loja principal (`find_service_area` sem loja = principal) até a
  etapa 4, porque o pedido ainda sai do estoque da principal. A venda manual também sai da principal até a 3d.
- 3b: a escolha de loja do painel fica no cookie `painel_loja` (id da loja ou `todas`); regras em
  `src/lib/admin-store.ts`. Com uma loja só, o seletor e a coluna "Loja" não aparecem.
- 3c: cada pessoa tem "Todas as lojas" (`staff_users.all_stores`) ou lojas escolhidas (`staff_store_access`);
  o convite guarda a escolha (`staff_invites.all_stores` / `store_ids`) e aplica no aceite. Quem vê só algumas
  lojas não libera "todas" nem lojas que não vê, não mexe nas lojas de quem vê todas, e ao salvar preserva as
  lojas da pessoa que ele mesmo não vê. Por enquanto isso controla o painel (seletor e listas); a regra no
  banco (RLS com `can_store`) entra na 3d.
- 3d-1: regra no banco por **políticas restritivas** (`as restrictive`), uma condição a mais que não apaga
  as regras antigas: equipe só vê/mexe em pedidos, itens, pagamentos, chamados, mensagens, liberações, links,
  movimentações e avise-me das lojas dela (e nos próprios, como cliente); áreas: só altera as das lojas dela.
  Ações com a chave de serviço conferem no código (`staffCanStore`): pedidos e liberações. Estoque e venda
  manual exigem acesso à loja principal até a 3d-2 (`principalIfAllowed`).
- 3d-2: Estoque mostra e movimenta a loja escolhida (entrada e ajuste conferem o acesso à loja); em "Todas as
  lojas" mostra o total da rede com o saldo de cada loja, a entrada pede a loja e o ajuste pede o seletor.
  Venda manual sai da loja escolhida (em "Todas", da principal), via `create_manual_order(p_store)`.
- **Regressivo automatizado (28/10, Playwright, superadmin):** entrada e ajuste na principal e na Bataguassu; site
  continua "esgotado" com estoque só na Bataguassu; "Todas as lojas" soma e mostra o saldo por loja; venda manual
  bloqueia item sem saldo na loja e baixa da loja certa; cancelamento devolve na loja do pedido; Pedidos filtra por
  loja; telas do painel e da loja abrem sem erro; seletor e Estoque no celular (390 px). Achou e corrigiu: saídas
  de estoque recusadas (`0039`). Dados do teste desfeitos (saldos voltaram; o pedido #564747 ficou como cancelado).
  **Não testado:** pessoa "só de uma loja" (precisa de uma segunda conta da equipe).
- ~~Achados do regressivo~~ corrigidos na 3d-3: o pedido mostra a loja e usa endereço/horário/assinatura dela;
  Produtos (lista e edição) mostram o estoque da loja escolhida, ou a soma com o saldo de cada loja.
- 3d-3: Painel inicial, Liberações e Clientes filtram SEMPRE pela loja (`storeFilterIds`; em Clientes,
  `customerStoreIds`, que não filtra para quem vê a rede toda numa rede de uma loja só). Clientes de uma loja =
  quem tem pedido (qualquer status) ou chamado nela; a ficha do cliente confere isso para quem é só de algumas
  lojas (`customerInStores`). Testado com superadmin nas duas lojas e, em 28/10, com uma conta "só de uma loja"
  (Vendedor, só Bataguassu, que também comprou como cliente em Presidente Venceslau): Painel inicial, Pedidos,
  Clientes, planilha, Liberações e Suporte só com a Bataguassu; pedido e ficha de cliente de Presidente Venceslau
  pelo link → "não encontrado"; Estoque, Produtos, Equipe e Configurações (fora do cargo) → volta ao Painel. Ajustes
  do teste: o menu mostra a loja da pessoa, grupo de menu vazio some, contadores do menu e "estoque mínimo" seguem
  a loja, e cada aviso de "Precisa de ação" só aparece para quem pode abrir a tela dele.
  **Antes de colocar alguém "só de uma loja" em produção: publicar estas mudanças na Vercel** (o site publicado
  ainda mostrava ao Vendedor os números da loja principal).
- 3d-4: `notify_staff(..., p_store)` grava a loja do aviso (pedido, chamado, liberação; estoque = principal até a
  etapa 4); `/api/push/dispatch` envia só para quem tem a loja (`inStore`, mesma regra do `can_store`); histórico com
  política restritiva `staff_notifications_store` e filtro do seletor. Aviso com `store_id` vazio = da rede (todos).
  Avisos antigos ficaram com a loja principal (padrão da 0030).
- Etapa 4 dividida em 4a/4b/4c (tabela acima), cada uma testada antes da próxima.
- 4a: `stores.online` ("Vende pelo site", só a principal ligada; a principal é obrigatoriamente ativa e online) e
  `profiles.preferred_store_id`. Regra da loja do site em `src/lib/site-store.ts` (`getSiteStore`): cookie `loja` →
  loja preferida da conta → principal, só entre lojas ativas e online. Contato pronto para a tela: `getSiteContact()` /
  `storeContact(loja)`; `waLink(texto, telefone)` recebe o número da loja. Já usam a loja: layout da loja (botão
  flutuante), rodapé, Minha conta, Suporte, e pedido e chamado do cliente (sempre a loja DO PEDIDO / DO CHAMADO).
  Com uma loja só no site, nada muda para o cliente. Sem a 0042 aplicada, cai na loja principal (não quebra).
  **Ainda com o contato fixo de `STORE` (trocar na 4b, junto com o seletor):** topo/menu, página do produto, carrinho,
  checkout, consulta de CEP e home. Enquanto só a principal vende pelo site, mostram os mesmos dados.
- 4b: a opção "Vende pelo site" entra na tela Lojas junto com o seletor do site: ligar uma segunda loja antes disso
  mostraria o estoque dela sem o checkout saber vender por ela. Corrigir também a dica da tela Lojas ("as áreas e a
  equipe continuam valendo para a loja principal"), desatualizada desde a 3b/3c.
- 4b (escrita): `checkout_calc` (0043) usa a loja do carrinho (ativa + online, senão a principal): saldo da LOJA,
  áreas DA LOJA (se não entrega, devolve `other_store_*` = outra loja do site que entrega), retirada só se a loja
  aceita (`pickup_unavailable`), cupom só de outras lojas recusado (`coupon_store`), link de liberação só da loja da
  liberação; `create_order` com a mesma regra de loja. Site: `getSiteStockMap()` + `withStoreStock()` trocam o saldo
  das variações pelo da loja escolhida (na principal não busca nada, o número da variação já é o dela) em home,
  catálogo, produto e carrinho; `getCart()` mantém `carts.store_id` = loja do site; "Adicionar" confere o saldo da
  loja. "📍 Sua loja" (`StorePicker`) na faixa azul do topo, só com 2+ lojas no site: lista das lojas e "Quem entrega
  no meu CEP?"; trocar (`chooseSiteStore`) grava cookie `loja`, a loja preferida da conta e a loja do carrinho, e
  recarrega a mesma página. "Calcular entrega" e checkout oferecem "Comprar em …" quando outra loja entrega no CEP.
  Carrinho e checkout mostram "Comprando em …". Pedido de liberação grava a loja do carrinho e abre o WhatsApp dela.
  Contato no navegador por contexto (`SiteContactProvider` / `useSiteContact`): botão do produto, menu do celular,
  vitrine, story e chamado aberto usam o WhatsApp da loja. Painel → Lojas: chave "Vende pelo site" (principal
  sempre ligada), selo "No site / Fora do site" e dica de como abrir uma loja.
- 4c (escrita): avise-me por loja — `stock_alerts` único por (variação, e-mail, loja); o pedido grava a loja do site;
  `notify_stock_alerts(variação, loja)` avisa no sininho, com o nome da loja, quando o saldo DA LOJA passa de 0 para
  mais (gatilho `store_stock_notify_back` em `store_stock`); reativar a variação avisa nas lojas com saldo. Equipe:
  `staff_push_store_stock` em `store_stock` ("🚫 Esgotou em …" / "📉 Estoque baixo em …", mínimo da loja ou da variação,
  só para quem tem a loja); sai o gatilho antigo em `product_variants`. Chamado aberto pelo site vai para a loja do
  pedido (se escolhido) ou para a loja do site. Cupons: campo "Vale em" (todas ou lojas escolhidas, grava
  `coupon_stores`), a lista mostra "🏬 vale em …" e o histórico do cupom mostra as mudanças de loja. Nomes de loja nos
  textos do site só aparecem com 2+ lojas no site (`multi` no contexto do contato).
- Teste da 4c (28/10, localhost, 0044 aplicada): cupom BINHO10 restrito à Bataguassu → lista "🏬 vale em Intell
  Bataguassu" e histórico "Eduardo · Vale em Intell Bataguassu · Adicionou"; devolvido para todas. Avise-me do Kugoo pedido
  no site (Presidente Venceslau) → entrada de 1 un. na loja → sininho "Voltou ao estoque! … na Intell Presidente
  Venceslau"; ajuste de volta a 0 → um aviso só, "🚫 Esgotou em Intell Presidente Venceslau: …" (o gatilho antigo saiu).
  Desfeito (saldo do Kugoo voltou a 0). Não testado na prática: chamado aberto pelo site indo para a loja do pedido
  ou do site (código simples; conferir no primeiro chamado com duas lojas no site).
- Teste da 4b (28/10, localhost, 0043 aplicada; Bataguassu ligada no site só durante o teste, com 1 Kugoo e uma área
  de teste): seletor aparece com 2 lojas; Kugoo "esgotado" em Presidente Venceslau; "Calcular entrega" com CEP de
  Bataguassu (79780-000) oferece "Comprar em Intell Bataguassu"; após trocar, produto com "Última unidade", WhatsApp da
  Bataguassu nos botões; carrinho "Comprando em Bataguassu"; trocar para Venceslau com o item no carrinho → "Esgotado
  em Intell Presidente Venceslau. Remova ou troque de loja"; checkout na Bataguassu com CEP 19400-000 → "Bataguassu não
  entrega, mas Presidente Venceslau entrega" + "Retirar em Bataguassu"; pedido #546943 (retirada, combinar com
  vendedor) criado na Bataguassu, reserva no estoque dela, endereço e WhatsApp dela no pedido. Celular: janela de
  lojas sobe de baixo. Ajustes do teste: janela fecha ao escolher a loja; "Última unidade"; texto do frete da outra
  loja; dica da tela Áreas atualizada. Desfeito: pedido cancelado, Kugoo da Bataguassu zerado, área de teste
  desativada ("TESTE 4b (desativada, pode apagar)"), Bataguassu fora do site, loja preferida da conta = principal.
- Teste da 4a (28/10, localhost, 0042 aplicada): histórico da loja principal mostra "Sistema · Vende pelo site: não →
- 5a (escrita): `transfer_stock(actor, variação, de, para, qtd, obs)` (0045) grava numa operação só uma saída na origem e uma entrada no destino, motivo `transfer`, ligadas por `inventory_movements.transfer_id`. Trava as duas linhas de `store_stock` na mesma ordem; só sai o disponível (físico − reservado); destino precisa estar ativo (origem pode estar inativa, para esvaziar uma loja que fecha). Passa pelo gatilho de sempre (0039), então total da rede, avise-me do destino e push de "Esgotou em …" da origem continuam funcionando sozinhos. Só o servidor chama (`service_role`); o painel confere permissão de estoque e acesso às DUAS lojas (`guard` em `estoque/actions.ts`). Painel → Estoque: botão "Transferir" com 2+ lojas; formulário mostra o disponível de cada loja.
- Teste da 5a (21/11, localhost, 0045 aplicada via `db push`, superadmin): produto inativo CAP-FECH-PRETO (15 em Presidente Venceslau). 16 un. → recusado ("não tem 16 un. disponível(is)"); origem = destino → recusado; 2 un. Venceslau → Bataguassu → 13 · 2, total 15, histórico "para …" / "de …" nas duas lojas; Vendedor sem permissão de estoque não abre a tela; celular 390 px ok. Desfeito (2 un. de volta, 15 · 0). **Não testado:** pessoa com estoque só de uma loja (precisa de uma conta assim).
- 5b (escrita): `/lojas` (lista) e `/lojas/[slug]` (página da loja) em `src/app/(loja)/lojas/`, regras em `src/lib/store-pages.ts`. Só lojas ativas e online (`getOnlineStores`); slug inexistente → 404. Página: endereço, horário, WhatsApp, telefone, retirada; mapa do Google embutido pelo endereço (sem chave de API) e "Como chegar"; "Pronta entrega nesta loja" (até 12, saldo DA LOJA via `stockMapFor`; na principal usa o número da variação); com 2+ lojas no site, "Comprar nesta loja" (`chooseSiteStore`) ou selo "Esta é a sua loja"; test drive com o WhatsApp dela; metadados próprios, canônico e JSON-LD `Store`. Rodapé: "Como chegar e horários →" para a loja do site e "Todas as lojas" com 2+ lojas. Sem migration (o slug já existia em `stores`).
- Teste da 5b (21/11, localhost, superadmin): `/lojas` com as duas lojas (Bataguassu já estava "No site" em produção) e selo "Sua loja"; Venceslau com 6 produtos em pronta entrega; Bataguassu sem estoque → mensagem de encomenda; "Comprar nesta loja" trocou o topo, o selo e o rodapé para Bataguassu; voltou para Venceslau pelo mesmo botão (desfeito); slug inexistente → 404; celular 390 px ok. Achou e corrigiu: mapa sem alfinete (endereço com travessões; `mapLinks` passou a montar "Rua, nº, Bairro, Cidade - UF, CEP, Brasil"). **Bataguassu é loja de teste** (todo o banco ainda é de teste, com reset previsto antes de publicar): horário vazio (o site mostra o de Venceslau no lugar), WhatsApp de 8 dígitos e endereço que o Google não encontra (mapa sem alfinete). Nas lojas reais, conferir esses três campos e o slug antes de publicar. Slug dela é `intell-bataguassu` (o da principal é `presidente-venceslau`); o painel não edita slug.
  sim"; home, Minha conta, Suporte e pedido do cliente abrem com o WhatsApp e o endereço da principal vindos do
  banco; um aparelho com a Bataguassu gravada (cookie) continua vendo a principal, porque ela não vende pelo site.

---

## Sumário

1. [Decisões já tomadas](#1-decisões-já-tomadas)
2. [A ideia central](#2-a-ideia-central)
3. [O que é da rede e o que é de cada loja](#3-o-que-é-da-rede-e-o-que-é-de-cada-loja)
4. [Experiência do cliente](#4-experiência-do-cliente)
5. [Painel da equipe](#5-painel-da-equipe)
6. [Quem vê o quê (permissões)](#6-quem-vê-o-quê-permissões)
7. [Casos difíceis e como ficam](#7-casos-difíceis-e-como-ficam)
8. [Fases de entrega](#8-fases-de-entrega)
9. [Anexo técnico: banco de dados e funções](#9-anexo-técnico-banco-de-dados-e-funções)
10. [Como migrar sem parar a loja](#10-como-migrar-sem-parar-a-loja)
11. [Roteiro de testes](#11-roteiro-de-testes)
12. [Perguntas ainda abertas](#12-perguntas-ainda-abertas)

---

## 1. Decisões já tomadas

| Pergunta | Decisão | O que isso significa |
|---|---|---|
| Preço pode variar por loja? | **Mesmo preço em todas** | O preço continua no produto. Promoção de uma loja só sai por **cupom restrito à loja**. |
| Como o dinheiro é recebido? | **Uma conta Mercado Pago** | Pagamento, verificação automática e aviso do Mercado Pago não mudam. Cada pedido sabe de qual loja é, e isso separa relatórios e avisos. |
| Todas vendem os mesmos produtos? | **Mesmo catálogo, estoque diferente** | O produto é cadastrado uma vez; muda só a quantidade em cada loja. |
| Cliente pode comprar de outra cidade? | **Sim, se a loja entregar no CEP** | Cada loja tem as **próprias áreas de entrega**. Compra sempre da loja escolhida; o checkout confere se ela entrega no CEP. |
| Vendedor de uma loja vê quais clientes? | **Só os da loja dele** | Quem comprou ou abriu chamado na loja. Protege dados de clientes das outras lojas. |
| Retirar em outra loja? | **Não: retira na loja do pedido** | Retirada em outra loja fica para a fase 3, junto com a transferência de estoque. |
| Pix e parcelas por loja? | **Iguais na rede toda** | Configurado uma vez em Configurações, como hoje. |
| Banners e janela de abertura | **Iguais para todas as lojas** | Uma home só para a rede. |
| Nota fiscal | **Ainda não definido** | Não afeta a fase 1. A loja ganha um campo **CNPJ opcional**, para não precisar mexer depois. |
| Lojas reais | **Cadastradas depois, pelo painel** | A fase 1 começa só com a Loja 1 (Presidente Venceslau); as outras entram pela tela Lojas. |

---

## 2. A ideia central

Hoje o sistema pensa como **uma** loja: o endereço e o WhatsApp estão escritos no código e o estoque é um
número só por produto. A proposta é criar o cadastro de **Lojas** e deixar claro, para cada informação, se ela é:

- **da rede**: igual para todas as lojas (catálogo, clientes, marca); ou
- **da loja**: cada uma tem a sua (estoque, endereço, WhatsApp, entregas, pedidos, equipe).

**Abrir uma loja nova = um cadastro no painel** (Lojas → Nova loja): dados, CEPs atendidos, equipe e estoque
inicial. Sem programador, sem mexer no código. É isso que dá escala.

Tudo o que existe hoje vira a **Loja 1 — Presidente Venceslau**. Enquanto houver uma loja só, o site e o
painel continuam iguais ao que são hoje (o seletor de loja nem aparece).

---

## 3. O que é da rede e o que é de cada loja

| Da rede (um só para todas) | De cada loja |
|---|---|
| Catálogo: produtos, fotos, descrições, especificações, categorias | **Estoque** de cada variação (físico, reservado, mínimo) |
| **Preço** e promoção do produto | Nome, cidade, endereço, horário, foto da fachada |
| Contas dos clientes | **WhatsApp** e telefone |
| Marca, banners, janela de abertura, selo Escolha do Binho | Retirada na loja (sim/não) |
| Configurações de pagamento (Pix, parcelas) | **Áreas de entrega** (CEPs e fretes) |
| Conta do Mercado Pago | **Pedidos**, vendas manuais, chamados, pedidos de liberação |
| Cupons da rede | Cupons só daquela loja |
| | Equipe que trabalha nela |
| | Notificações (push) da equipe dela |

---

## 4. Experiência do cliente

O objetivo é que o cliente **perceba a loja sem tropeçar nela**: a loja aparece onde importa e é pedida
só quando precisa.

### 4.1 Topo do site: "Sua loja"

```
┌────────────────────────────────────────────────────────────┐
│ ☀ INTELL     📍 Sua loja: Presidente Venceslau ▾   🔍 👤 🛍 ☰ │
└────────────────────────────────────────────────────────────┘
```

- **Primeira visita:** o site **sugere** uma loja, sem bloquear a navegação:
  1. se o cliente já informou CEP antes → a loja que atende aquele CEP;
  2. senão, pela localização aproximada (só se o cliente permitir) → a loja mais próxima;
  3. senão → a loja principal (Loja 1).
  Aparece um aviso discreto: "Mostrando estoque de **Presidente Venceslau**. [Trocar]".
- **Trocar a loja:** abre uma lista com as lojas (cidade, endereço, horário, "aberta agora") e um campo de
  CEP: "Digite seu CEP e mostramos quem entrega".
- A escolha fica salva no aparelho e, com login, na conta do cliente (vale no celular e no computador).
- No celular, a loja aparece também no menu ☰, no topo.

### 4.2 Catálogo e página do produto

- O selo de estoque ("Em estoque", "Últimas 2", "Esgotado") passa a ser **da loja escolhida**.
- Página do produto:
  ```
  ✔ Disponível em Presidente Venceslau · 3 unidades · pronta entrega
  Ver em outras lojas ›
  ```
  "Ver em outras lojas" lista as demais com estoque e cidade, e um botão "Comprar nesta loja".
- Esgotado na loja escolhida e disponível em outra:
  ```
  Esgotado em Presidente Venceslau
  ✔ Disponível em Assis (2 un.)  [Comprar em Assis]   🔔 Avise-me aqui
  ```
- Filtro no catálogo: **"Só o que tem na minha loja"**.

### 4.3 Carrinho

- O carrinho é **de uma loja** (aparece no topo: "Comprando em Presidente Venceslau").
- Se o cliente **trocar de loja** com itens no carrinho: os itens continuam, a disponibilidade é conferida de
  novo e o que faltar fica marcado ("Assis tem só 1"), com a opção de voltar para a loja anterior.

### 4.4 Checkout (as três situações de entrega)

O cliente informa o CEP como hoje. O sistema confere com as **áreas da loja escolhida**:

| Situação | O que o cliente vê |
|---|---|
| A loja escolhida entrega no CEP | Entrega normal, frete da área dessa loja. |
| Não entrega, mas **outra loja entrega** | "Presidente Venceslau não entrega no seu CEP. **Assis entrega** (frete R$ 30). [Comprar em Assis] ou [Retirar em Presidente Venceslau]" |
| Nenhuma loja entrega | Retirada na loja escolhida, ou "Consultar entrega pelo WhatsApp" → pedido de liberação **para a equipe dessa loja**. |

A retirada mostra o endereço e o horário **da loja do pedido**.

### 4.5 WhatsApp (ponto essencial)

- Botão flutuante, "Pedir pelo WhatsApp", rodapé e menu: a conversa abre no **WhatsApp da loja escolhida**,
  e a mensagem já diz a loja ("Olá! Vim pelo site, loja de Assis…").
- Sem loja escolhida ainda: o botão abre primeiro a lista "Com qual loja você quer falar?" (cidade e
  endereço), e só depois o WhatsApp.
- No pedido, o botão de WhatsApp é sempre o **da loja do pedido** (mesmo que o cliente tenha trocado de loja
  depois).

### 4.6 Pedido, conta e suporte

- O pedido mostra "Loja: Assis · Rua…, nº… · (18) 9…" e o horário de retirada.
- Em "Minha conta": loja preferida (dá para trocar) e, em cada pedido, a loja.
- Abrir chamado (manutenção, garantia, dúvida): o cliente escolhe a loja (já vem marcada a escolhida ou a
  do pedido). O chamado vai para a equipe **dessa loja**.
- Avise-me: avisa quando o produto voltar **na loja escolhida pelo cliente** (a mensagem diz qual).

---

## 5. Painel da equipe

### 5.1 Seletor de loja

```
┌────────────────────────────────────────────┐
│ ☀ INTELL           🏬 Todas as lojas ▾      │   ← só aparece para quem vê mais de uma loja
└────────────────────────────────────────────┘
```

- Opções: **Todas as lojas**, ou uma loja. A escolha vale para todas as telas até trocar.
- Quem tem acesso a **uma loja só** não vê seletor: o painel já é da loja dele.
- O nome da loja aparece no topo de cada tela ("Pedidos · Assis"), para ninguém confundir.

### 5.2 Como cada tela muda

| Tela | Com uma loja selecionada | Em "Todas as lojas" |
|---|---|---|
| **Painel inicial** | Números e pendências da loja | Consolidado + **comparação entre lojas** (receita, pedidos, ticket médio) |
| **Pedidos** | Só os da loja | Todos, com a coluna "Loja" e filtro |
| **Venda manual** | Registra na loja selecionada | Pede para escolher a loja |
| **Estoque** | Saldo e movimentações da loja; entrada e ajuste nessa loja | Tabela com uma coluna por loja + total |
| **Produtos** | Catálogo da rede; "Disponível" mostra a loja | Mostra o total e o detalhe por loja |
| **Liberação de vendas** | Pedidos de liberação da loja | Todos, com a loja |
| **Suporte** | Chamados da loja | Todos, com a loja |
| **Áreas atendidas** | CEPs e fretes da loja | Todas as áreas, agrupadas por loja (e alerta de CEP atendido por duas lojas) |
| **Cupons** | Cupons que valem nessa loja | Todos, com "vale em: todas / X, Y" |
| **Clientes** | Clientes que compraram ou abriram chamado na loja | Todos |
| **Equipe e cargos** | — | Cargo **e** lojas de cada pessoa |
| **Lojas** (nova) | Dados da loja | Lista de lojas, criar e desativar |
| **Configurações** | — | Da rede (Pix, parcelas, prazos) |
| **Notificações** | Avisos das lojas que a pessoa acompanha | |

### 5.3 Tela "Lojas" (nova)

Cadastro: nome ("Intell Assis"), cidade/UF, endereço com CEP, localização no mapa, WhatsApp, telefone,
horário de funcionamento, retirada na loja (sim/não), foto, ativa/inativa, ordem na lista.
Atalhos: "Áreas de entrega desta loja", "Equipe desta loja", "Estoque inicial" (copiar zerado ou importar).

---

## 6. Quem vê o quê (permissões)

Duas perguntas independentes para cada pessoa da equipe:

- **O que ela faz?** → o **cargo**, como hoje (Vendedor, Estoque, Gerente…).
- **Onde ela faz?** → **Todas as lojas** ou **só as lojas marcadas**.

| Pessoa | Cargo | Lojas | Resultado |
|---|---|---|---|
| Binho (dono) | Superadmin | Todas | Vê e faz tudo, em todas as lojas |
| Gerente regional | Gerente | Venceslau e Assis | Tudo de gerente, só nessas duas |
| Maria | Vendedor | Assis | Pedidos, liberações, clientes e suporte **só de Assis**; não vê seletor |
| João | Estoque | Venceslau | Estoque **só de Venceslau** |

Regras:
- A regra vale **no banco de dados**, não só na tela (como as permissões de hoje): a Maria não consegue ver
  um pedido de Venceslau nem digitando o endereço da página.
- **Catálogo, cupons da rede, configurações, lojas e equipe** são da rede: só cargos com essa permissão e
  acesso a "Todas as lojas" mexem.
- Os **avisos (push)** seguem a mesma regra: pedido pago em Assis avisa só quem tem acesso a Assis.
- Convite de equipe passa a pedir também as lojas.

---

## 7. Casos difíceis e como ficam

| Caso | Como fica |
|---|---|
| Cliente troca de loja com o carrinho cheio | Itens ficam; disponibilidade conferida de novo; o que faltar fica marcado, com opção de voltar à loja anterior. |
| CEP atendido por duas lojas | Vale a loja escolhida pelo cliente, se ela atender; senão o checkout sugere a outra. O painel avisa quando duas lojas cobrem o mesmo CEP. |
| Cupom de uma loja e o cliente troca de loja | O cupom deixa de valer, com a mensagem "Este cupom vale só na loja de Assis". |
| Cupom da rede | Vale em todas, como hoje. |
| Pedido aguardando pagamento e a loja zera o estoque | Não acontece: a reserva já separou a unidade **daquela loja**. |
| Avise-me | Avisa quando voltar na loja que o cliente tinha escolhido; a mensagem cita a loja. |
| Venda manual | Baixa o estoque da loja onde foi feita. |
| Liberação fora da área | Vai para a equipe da loja escolhida; ela define frete e libera. |
| Loja desativada | Some do seletor do site; pedidos antigos continuam visíveis no painel. |
| Produto inativo | Some em todas as lojas (catálogo é da rede). |
| Transferir estoque entre lojas | **Pronto (21/11):** Estoque → "Transferir". Sai de uma loja e entra na outra na hora, com histórico nas duas. Reservado para pedido não sai. |
| Pedido feito antes do multiloja | Fica como Loja 1. |
| Cliente sem loja escolhida chega direto num produto pelo Instagram | Vê o estoque da loja sugerida (seção 4.1), com "Trocar". |

---

## 8. Fases de entrega

Cada fase termina com um **teste de aceite** no ambiente real antes da próxima.

### Fase 1 — Base (o essencial para abrir a 2ª loja)
- Cadastro de lojas (tela Lojas); tudo que existe vira Loja 1.
- Estoque por loja (entrada, ajuste, reserva, venda, devolução, venda manual).
- Pedidos, chamados, liberações e áreas de entrega ligados à loja.
- Site: seletor "Sua loja", estoque da loja escolhida, carrinho e checkout por loja (as três situações de
  entrega), endereço/WhatsApp/horário vindos da loja.
- Painel: seletor de loja, telas filtradas, acesso da equipe por loja (no banco), push por loja.
- **Aceite:** cadastrar a 2ª loja, dar entrada de estoque nela, comprar nela com entrega e retirada, e a
  equipe dela ver só os pedidos dela.

### Fase 2 — Experiência
- "Ver em outras lojas" e "Comprar nesta loja" no produto; filtro "só o que tem na minha loja".
- WhatsApp com escolha de loja em todos os botões.
- Cupons por loja.
- Painel inicial com comparação entre lojas.
- Loja sugerida por localização.
- **Aceite:** homologação com a loja.

### Fase 3 — Depois
- ✅ Transferência de estoque entre lojas (21/11, `0045`).
- ✅ Página de cada loja (`/lojas/[slug]`), boa para busca local no Google (21/11).
- Contas Mercado Pago separadas por loja (se um dia houver CNPJs separados).

---

## 9. Anexo técnico: banco de dados e funções

### 9.1 Tabelas novas

| Tabela | Campos principais |
|---|---|
| `stores` | `id`, `slug`, `name`, `city`, `state`, `cep`, `street`, `number`, `district`, `lat`, `lng`, `whatsapp`, `phone`, `hours` (texto), `pickup_enabled`, `cnpj` (opcional), `active`, `sort_order`, `is_default` |
| `store_stock` | `store_id`, `variant_id` (chave dupla), `stock`, `reserved`, `min_stock` — com as mesmas travas de hoje (`stock >= 0`, `reserved <= stock`) |
| `staff_store_access` | `user_id`, `store_id` — lojas de quem **não** tem acesso a todas |
| `coupon_stores` | `coupon_id`, `store_id` — vazio = vale em todas |

### 9.2 Colunas novas

| Tabela | Coluna | Observação |
|---|---|---|
| `orders` | `store_id` (obrigatória) | Loja do pedido |
| `inventory_movements` | `store_id` (obrigatória) | Toda movimentação é de uma loja |
| `service_areas` | `store_id` (obrigatória) | Áreas de entrega por loja |
| `sale_release_requests` | `store_id` | Para a equipe certa |
| `support_tickets` | `store_id` | Idem |
| `stock_alerts` | `store_id` | Avise-me por loja |
| `carts` | `store_id` | Carrinho de uma loja |
| `profiles` | `preferred_store_id` | Loja preferida do cliente |
| `staff_users` | `all_stores` (padrão: sim) | Acesso a todas as lojas |
| `staff_notifications` | `store_id` | Push só para a equipe da loja |

`product_variants.stock / reserved / min_stock` deixam de ser usados (mantidos durante a transição, depois
removidos). A visão `product_availability` passa a ser por loja.

### 9.3 Funções do banco que passam a receber a loja

`checkout_calc`, `checkout_quote`, `create_order`, `mark_order_paid`, `release_order_stock`, `cancel_order`,
`create_manual_order`, `apply_inventory_movement` (gatilho), `expire_stale_orders`, `find_service_area`
(passa a devolver as lojas que atendem o CEP), `release_sale`, gatilhos de avise-me (0027) e de push (0028).

### 9.4 Permissões no banco

- Nova função `can_store(store_id)`: verdadeiro para superadmin, para quem tem `all_stores` e para quem tem
  a loja em `staff_store_access`.
- As regras de acesso (RLS) de pedidos, estoque, chamados, liberações e áreas passam de
  `has_permission(módulo, ação)` para `has_permission(módulo, ação) and can_store(store_id)`.
- O envio de push filtra a equipe também por `can_store`.

### 9.5 No site (Next.js)

- `STORE` (endereço e WhatsApp fixos em `src/lib/store.ts`) é substituído pela loja vinda do banco.
- Loja escolhida pelo cliente: cookie `loja` + `profiles.preferred_store_id`.
- Loja selecionada no painel: cookie `painel_loja`, validado contra `can_store`.

---

## 10. Como migrar sem parar a loja

1. Criar `stores` e cadastrar a **Loja 1** com os dados de hoje (`src/lib/store.ts`).
2. Criar `store_stock` copiando o estoque atual de cada variação para a Loja 1.
3. Preencher `store_id` = Loja 1 em pedidos, movimentações, áreas, chamados, liberações, avise-me e carrinhos.
4. Trocar as funções do banco pelas versões com loja (com Loja 1 como padrão enquanto o site não manda a loja).
5. Publicar o site novo. Com uma loja só, o seletor não aparece: nada muda para o cliente.
6. Conferir que os saldos batem (estoque antigo = estoque da Loja 1) e só então desligar as colunas antigas.

Tudo em migrations numeradas, com a conferência de saldo no próprio script (se não bater, a migration
para e nada é alterado).

---

## 11. Roteiro de testes

- [ ] Com uma loja só, o site e o painel funcionam exatamente como antes (sem seletor).
- [ ] Saldo de estoque de cada variação = saldo da Loja 1 depois da migração.
- [ ] Cadastrar a Loja 2 com áreas de entrega e equipe.
- [ ] Entrada de estoque só na Loja 2: o produto aparece "Esgotado" na Loja 1 e "Disponível" na Loja 2.
- [ ] Comprar na Loja 2 com entrega: reserva e baixa saem da Loja 2; Loja 1 intacta.
- [ ] CEP da área da Loja 1 comprando na Loja 2: checkout sugere a Loja 1.
- [ ] Pedido expirado/cancelado devolve a reserva **na loja certa**.
- [ ] Vendedor só da Loja 2: não vê pedidos, estoque, chamados nem clientes só da Loja 1 (inclusive
      tentando abrir o endereço de um pedido da Loja 1).
- [ ] Push de "pedido pago" na Loja 2 chega só para quem acompanha a Loja 2.
- [ ] Cupom só da Loja 2 recusado na Loja 1, com a mensagem certa.
- [ ] WhatsApp do site e do pedido abre o número da loja certa.
- [ ] Verificação automática do Mercado Pago e expiração de pedidos continuam funcionando.

---

## 12. Perguntas ainda abertas

Todas as perguntas da primeira versão foram respondidas em 27/10/2026 (ver a tabela da seção 1).
Novas dúvidas que surgirem durante a construção entram aqui.


## Loja escolhida pelo cliente (ROADMAP A3, 23/11/2026)

- **"Confirmada"** = a pessoa escolheu a loja neste aparelho (cookie `loja`) ou na conta (`profiles.preferred_store_id`).
  Função: `isSiteStoreConfirmed()` em `src/lib/site-store.ts`. Com **uma loja só** no site, é sempre confirmada.
- **Primeira visita** sem loja confirmada: a janela da loja (`src/components/store/store-picker.tsx`) abre sozinha
  como **"Onde você está?"** (CEP, "Usar minha localização" e lista; "Só olhando" fecha nesta visita). Espera o story
  da home fechar. Não abre em /lojas, login, termos, Minha conta e pedido.
- **Confirmação obrigatória** antes de: pôr na sacola (`askStore()` de `src/lib/store-gate.ts` em `product-buy.tsx`),
  abrir **qualquer** link de WhatsApp (o store-picker intercepta os cliques; exceto nas páginas /lojas/..., onde o
  WhatsApp já é da loja) e o **checkout** (volta para `/carrinho?loja=confirmar`, que abre a janela e segue para o checkout).
- **Posição da loja** (migration `0050_store_location.sql`: `stores.latitude/longitude`, opcionais, uma não existe sem a
  outra): preenchida à mão em Painel → Lojas ("Posição no mapa", colada do Google Maps; validada por `parseLatLng` em
  `src/lib/geo.ts`). Usada em **"Usar minha localização"** (a loja mais perto é calculada **no aparelho**; a localização
  do cliente não vai para o servidor) e no **mapa da página da loja** (ponto exato em vez do endereço).
- **Vitrine** (ROADMAP M1): na home, produto esgotado **na loja escolhida** sai dos destaques, da Escolha do Binho e
  das Novidades (`inShowcase` em `src/lib/showcase.ts`); continua no catálogo e na busca.
- **Atendimento** (ROADMAP A1): o botão flutuante mostra o **nome da loja** e o sol da logo da Intell; as mensagens de
  WhatsApp não usam mais o nome do dono.
