# Roadmap — o que falta para uma loja profissional

## Decisões de 17/12/2026 e plano até a virada

> **Até a virada, esta seção vale no lugar das anteriores.** Vercel Pro e Supabase Pro contratados (16/12); a conta do
> Mercado Pago da loja está parada na análise de documentos do CNPJ, por isso a virada acontece **sem pagamento online**.
> O cadastro dos produtos começa já: o Eduardo fotografa na loja e cadastra, **sem saber ainda preço nem estoque**.

### Achado de 17/12 (bloqueava a virada) ✅ resolvido no mesmo dia

A decisão de 05/12 ("Mercado Pago desligado, pronto para ligar") não tinha sido implementada: o checkout sempre oferecia
Pix e cartão pelo Mercado Pago. Resolvido pelo item 2 (0080): o pagamento online liga e desliga em Configurações →
Pagamentos, e instalação nova nasce desligada.

### O que entra antes da virada (na ordem de construção)

| Ordem | Item | Decisão |
|---|---|---|
| 1 | **Cadastro com preço e estoque a definir** ✅ 17/12 (0078, 0079) | Preço passa a ser opcional. Produto sem preço fica "Preço a definir", **fora do site** e fora da venda manual; para ativar, o sistema pede o preço. Estoque inicial e custo continuam opcionais. Lista de produtos ganha o filtro **Pendentes** (sem preço, sem estoque, sem custo, sem foto). Nova tela **Revisar preços e estoque**: uma linha por produto, preço, quantidade e custo editáveis direto na tabela, para fechar tudo com a loja de uma vez |
| 2 | **Área de pagamentos (gateway) em Configurações** ✅ 17/12 (0080) | Configurações → **Pagamentos**: escolher o gateway (Mercado Pago; **Asaas** aparece "em breve") e ligar/desligar **Pix online** e **cartão online**; "Combinar com o vendedor" sempre ligado. Só o Superadmin altera. Para ligar, testa a conexão (Edge Function `pagamento-status`) e recusa se faltar chave, se a chave for recusada ou se for modo de teste na produção. O banco recusa pedido com forma desligada. Desligado, o site para de mostrar preço no Pix e parcelas. **Decidido:** chaves ficam nos segredos do servidor (a tela só mostra se existem). Desconto do Pix e parcelas continuam em Configurações. Para o Asaas: comentário no topo de `src/lib/payment-gateway.ts` |
| 3 | **Banners da home solar** sem os destaques da Mobilidade (sobra do A4) ✅ 17/12 | Cada área mostra só o que é dela: Solar → "Home solar: banners e kits" com os kits em destaque; Mobilidade só os produtos dela; Geral tudo, com etiqueta. Setas trocam só com o vizinho da mesma tela |
| 4 | **Avise-me quando o produto inteiro é reativado** ✅ 17/12 (0081) | Reativar o produto dispara o aviso das variações ativas nas lojas com saldo |
| 5 | **Gerenciador de menu (ligar e desligar módulos)** ✅ 17/12 (0082) | Configurações, só Superadmin: lista do menu por área (Solar, Mobilidade, Geral) com liga/desliga. Desligado some do menu de todos e a tela mostra "módulo desligado"; nada é apagado. Diferente do cargo: o cargo diz **quem** vê; o gerenciador diz **o que a loja usa** |
| 6 | **C2 exportar relatórios** ✅ 17/12 (0083) | Permissão especial **"Exportar"** no cargo, por área: relatórios de vendas, relatórios solares e planilha de clientes. Sem ela, somem imprimir/PDF e planilha. Cargos existentes vieram com ela marcada |
| 7 | **Números de gestão que faltam** ✅ 17/12 (0084) | Em Relatórios: tempo até o 1º atendimento solar (conta a partir de 17/12), estoque parado (60 dias) e valor pelo custo, movimentações do período, cupons, instalações (concluídas, atrasadas, fechamento → instalação), suporte por tipo e vendas por pessoa da equipe |
| 8 | **Telas de detalhe e cadastro no celular** ✅ 17/12 | Todas as telas do painel revisadas num iPhone simulado; corrigidos fotos do produto, banners da home, números do cliente, editor de cargo, áreas de toque pequenas e links "Editar" que não desciam ao formulário |
| 9 | **Conferir o B3** ✅ 17/12 | Conferido de ponta a ponta (peças fora do site, materiais no orçamento, proposta em PDF, reserva no Fechado, "o que comprar", baixa do kit e dos materiais na instalação, com teste novo). Acrescentado: custo estimado do material e margem da proposta no orçamento, para quem tem "Custo e margem" |
| 10 | **Varredura completa** ✅ 17/12 | Feito: `docs/CENARIOS.md`, testes de tela no CI (20 testes: site, compra, todas as telas com Superadmin, Vendedor e Estoque, transferência, no computador e no celular). Plano original: cenários e critérios de aceite por área em `docs/CENARIOS.md`; os principais viram **testes de tela automáticos (Playwright)** que rodam a cada mudança (item G, passo 5); passada em todas as telas no computador e no celular, com cada cargo; corrigir o que aparecer |
| 11 | **Virada** | Roteiro em `docs/GO-LIVE.md` |

### Depois da virada

- **E-mails automáticos** (confirmação de pedido, link de liberação, avise-me sem conta, resumo diário): primeira semana.
  Só dá para testar de verdade com o domínio verificado no Resend. Os e-mails de cadastro e "esqueci a senha" não
  precisam de código (SMTP do Resend no Supabase, feito na virada).
- **Mercado Pago de produção**, quando a conta da loja for aprovada: ligar na área de pagamentos (item 2).
- **Segundo gateway (Asaas)**, se a loja quiser comparar taxas: novo adaptador na área de pagamentos.
- **M3 (código aleatório nos pedidos):** os pedidos já usam número sorteado de 6 dígitos; se isso basta, fechar o item.

## Decisões de 05/12/2026 e plano até o go-live (10/12)

> Projeto apresentado e vendido à Intell. Decisões tomadas por enquete em 05/12, a partir das anotações do Eduardo e do
> pedido do cliente. Substituída pela seção de 17/12 acima (o go-live de 10/12 não aconteceu; as decisões de negócio
> daqui continuam valendo).

### O que mudou no entendimento do negócio

- **Toda venda fecha no WhatsApp**, nas duas áreas. A Mobilidade começa **sem gateway**: o sistema passa a ser o registro
  da venda (quem vendeu, como foi pago, comprovantes e recibo).
- **Energia solar não tem estoque:** fecha o pedido → compra o material → entrada pela nota (um lote com placas, inversores
  e outras peças) → reserva para o pedido → baixa na instalação. O "faltam peças" vira a **lista de compra do pedido**.
- **A pessoa é o centro, não a loja:** meta, comissão e relatório por funcionário. O vendedor só vê os números dele; o
  gestor vê tudo.
- Na venda há, em geral, **recibo ou contrato**; nota fiscal de saída só em financiamento. **Nota fiscal (J) fica para
  depois:** o escritório da loja já emite. Na entrada de estoque, só a foto ou o arquivo da nota de compra.

### Decisões (enquete de 05/12)

| Tema | Decisão |
|---|---|
| Entrega | **Go-live completo em 10/12**, feito no fim do desenvolvimento |
| Mínimo para ter comissão | Escolhido **por pessoa**: número de vendas OU valor vendido no mês |
| Cálculo da comissão | **% por área** (Mobilidade e Solar), por pessoa, com a caixa **"mesmo % nas duas áreas"**; sobre venda paga ou orçamento solar fechado |
| O que o vendedor vê | As vendas e orçamentos **dele** + os **novos sem dono** (para assumir); nunca os números dos colegas |
| Atribuir e trocar vendedor | Venda manual: já vem quem está logado, quem lança pode trocar. Venda não finalizada: cargo com **"Trocar vendedor"**. Venda finalizada e compra do site (nasce sem vendedor): só cargo com **"Atribuir e trocar vendedor de qualquer venda"** (gestor). Toda troca vai para o histórico; comissão e meta acompanham |
| Lead solar | O vendedor **assume** (como hoje); depois de **Fechado**, só o gestor troca o responsável |
| Troca com comissão já paga | **Avisa e pede confirmação**; a diferença entra como ajuste no mês seguinte |
| Checkout da Mobilidade | **"Finalizar pelo WhatsApp"**: pedido "combinar com o vendedor" com reserva de 24 h; Mercado Pago desligado, pronto para ligar |
| Regra de desenho (sistema todo) | Simplificar com atalhos: "mesmo valor para as duas áreas", campos já preenchidos com o padrão, "aplicar a todos" |

### Permissões finas (base do sigilo)

- Continua: cada área do cargo com **não vê / só vê / vê e edita**.
- Novo: **permissões especiais** (caixinhas) dentro da área e **alcance** (só os meus / a loja / todas as lojas da pessoa).
  Regras no banco (RLS), com teste de permissão.
- Caixinhas iniciais: trocar vendedor; atribuir e trocar vendedor de qualquer venda; ver a equipe toda; ver custo e
  margem; ver salário e comissão. Outras (o que cada cargo vê dentro de uma área) a decidir depois, com calma.

### Recibo de venda (modelo padrão; ajustar com a loja)

- Logo, razão social, CNPJ, endereço e telefone da loja que vendeu; código (ex.: REC-4M8T2K) e data.
- Cliente: nome, CPF, endereço e telefone (do cadastro).
- Itens: descrição, quantidade, valor unitário e total; **nº de série ou chassi** opcional por item.
- Pagamento: forma e parcelas; "Recebi de [cliente] a quantia de R$ X (valor por extenso)".
- Vendedor, garantia, observações, assinaturas do cliente e da loja; rodapé "Este recibo não substitui a nota fiscal".
- PDF para imprimir ou mandar no WhatsApp; na venda de Mobilidade e no orçamento solar fechado.

### Prioridades

**P0 (define a entrega)**
1. Vendedor em toda venda (pedido manual e orçamento solar), com as regras de atribuição acima.
2. Forma de pagamento (Pix; cartão à vista ou parcelado; boleto à vista ou parcelado; financiamento) e anexos (recibo,
   comprovante de pagamento, contrato) em foto, PDF ou DOCX, com visualização na própria tela. No orçamento solar, a
   partir de Fechado.
3. Recibo gerado pelo sistema.
4. Sigilo e permissões finas.
5. Metas por pessoa (hoje são por loja, 0065), comissão (salário, %, mínimo) e relatório do funcionário.
6. Solar sem estoque: materiais do pedido (kit e avulsos, ou material novo na hora), entrada em lote com foto da nota,
   reserva que se atualiza sozinha ao repor + botão "Verificar e reservar", aviso "X pedidos aguardando material:
   comprar Y" no início do painel Solar e no Estoque.

**P1**
- Agenda: compromisso concluído ainda aparece em "hoje"; responsável por compromisso, com aviso; cobrança quando passa do
  horário sem atualizar o status; anexo da assinatura do cliente ao concluir a instalação, visível também no orçamento
  (ao lado de contrato e pagamento).
- Relatórios: a impressão está quebrada → tabela para imprimir e exportar (Excel/CSV), item C2.
- Login: voltar para onde a pessoa estava, na mesma área (ex.: vendo Energia solar).
- Liga e desliga de módulos no painel, para esconder o que a loja não vai usar agora.
- Checkout da Mobilidade pelo WhatsApp (decisão acima).

**Se sobrar tempo, senão depois:** mostrar que o produto tem em outra loja e oferecer a compra; melhorar a configuração do
formulário solar; ajustar a logo; "visão de trabalho das lojas" (a detalhar); nota fiscal (J).

### Cronograma até o go-live

| Dia | Entrega |
|---|---|
| Dom 06/12 | Permissões finas e alcance; vendedor em toda venda; regras de atribuição (migration 0066) |
| Seg 07/12 | Forma de pagamento, anexos com visualização, recibo; metas por pessoa e comissão |
| Ter 08/12 | Relatório do funcionário; Solar sem estoque; checkout pelo WhatsApp |
| Qua 09/12 | Agenda, relatórios em tabela e exportação, login, módulos, limpeza dos dados de teste |
| Qui 10/12 | Go-live (GO-LIVE.md), conferência e treino da equipe |

Se atrasar, cai o P1; o P0 fica.

### Pedido à loja (05/12) para o go-live

E-mail da loja (dono das contas); **domínio** no CNPJ (urgente: sem ele não chegam os e-mails de cadastro e de senha);
Supabase Pro e Vercel Pro no nome da loja, com o Eduardo como membro; Google Cloud, se usar login com Google; razão
social, CNPJ, endereço, e-mail de privacidade e advogado dos textos legais. Mercado Pago de produção pode ficar para
depois (checkout pelo WhatsApp).

## Situação em 25/11/2026 e como seguir

### Entregue em 24 e 25/11/2026 (PRs #17 a #27, detalhes no Histórico da DOCUMENTACAO)

| Item | PR | Migration |
|---|---|---|
| Sombra do botão, garantia "12 meses", linhas duplicadas no kit, endereço da instalação pelo CEP | #17 | — |
| Estoque da Solar separado da Mobilidade | #18 | — |
| **C1** custo de compra, custo médio por loja, margem e valor do estoque | #19 | 0059 |
| Informar custo do estoque existente | #20 | 0060 |
| Tipo de loja (só solar / só mobilidade) e categorias por área no cadastro | #21 | 0061 |
| Valores da venda solar (proposta, kWp, valor fechado, motivo) e máscara de dinheiro | #22 | 0062 |
| Relatórios: geral, mobilidade e energia solar (período, loja, imprimir/PDF) | #23 | — |
| Valor pago no estoque inicial do cadastro | #24 | — |
| **B2 parte 2** página do kit e produção combinada por loja (Atlas INPE 2017) | #25 | 0063 |
| Kit ligado ao estoque: reserva no Fechado, baixa na instalação, estoque e custo do kit | #26 | 0064 |
| Painel de gestão: metas do mês, previsão, funil solar, visão por loja | #27 | 0065 |

### Pendências imediatas (antes de usar de verdade)

- **Banco de produção:** as migrations 0059 a 0065 estão no desenvolvimento e no de testes. Se o site no ar usa outro
  projeto do Supabase, rodar `npx supabase db push` nele ANTES de publicar o código.
- **Cadastros:** metas do mês (Geral → Metas), custo dos produtos (Estoque → Informar custo), valor fechado dos pedidos
  solares já fechados, foto e descrição das peças, geração medida de cada loja (Lojas).
- **Dados de teste:** apagar ou desativar "dgsdgsrgsrgsr fd", "Teste Claude 3/4", o pedido SOL-ZXX5JE e a instalação de
  27/11 ligada a ele; renomear o kit de teste (hoje 5,58 kWp).
- **Sobras conhecidas:** ~~Banners da home solar ainda mostram destaques da Mobilidade (A4)~~ (resolvido em 17/12); reserva de peças não se completa
  sozinha quando chega estoque; reabrir uma instalação concluída não devolve as peças (fazer por ajuste).

### Nova ordem de construção (25/11/2026)

1. **Para entrar no ar:** S1–S4 (segurança) → GO-LIVE.md (contas e chaves de produção) → e-mails transacionais e alerta de
   erros (F) → sitemap, robots, prévia, ícone e analytics com o aceite de cookies (F) → **J nota fiscal**, se o site vender
   desde o primeiro dia → avaliações do Google por loja.
2. **Gestão:** **C2** exportar relatórios (Excel/CSV + permissão "Exportar relatórios") e os números que faltam nos
   relatórios (tempo até o primeiro atendimento, estoque parado, cupons, instalações, suporte, equipe).
3. **Energia solar:** **B3** materiais de instalação e PDF do orçamento → **B2 partes 3 e 4** (calculadora por faixa de
   consumo com sol da cidade do cliente; perguntas por tipo de kit).
4. **Qualidade:** testes de tela com Playwright (G), K (qualidade no PR), M2 (Next.js 16).
5. **Crescimento:** E onboarding → W WhatsApp automático → D cursos → L métricas → I documentação por parte.

### Como seguir (passo a passo de cada mudança)

1. `git checkout main && git pull && git checkout -b nome-da-mudanca`
2. Mudança no banco: nova migration numerada (a próxima é **0066**), com comentário no topo explicando a regra; RLS
   ligada; permissões explícitas; teste em tests/db.
3. Aplicar nos dois bancos: `npx supabase db push` (desenvolvimento) → `npm run db:types` →
   `npx supabase link --project-ref pmtonejcxeikinsfplbe` → `npx supabase db push` (testes) →
   `npx supabase link --project-ref bhmorbmeiedtaltiabyy` (volta). Erro 502: esperar 1 minuto e repetir.
4. `npx tsc --noEmit` e os testes do que mudou; testar no `npm run dev` (computador e celular 390 px).
5. Anotar no Histórico da DOCUMENTACAO; commit; push; PR; esperar "All checks have passed"; merge.
6. **Um PR de cada vez:** todos escrevem no Histórico; fazer o merge de um antes de começar o próximo evita conflito.


> Lista viva de tudo que ainda vai ser construído, desenhado ou decidido. Criada em 21/11/2026 juntando as anotações
> do Eduardo, o "O que ainda falta" da `DOCUMENTACAO.md` e o que apareceu no código. Decisões tomadas por enquete em 21/11.
> Configuração de contas e chaves para produção fica no [`GO-LIVE.md`](GO-LIVE.md).
>
> **Situação:** 💭 a desenhar · 📐 desenhado (decidido, pronto para detalhar e construir) · 🚧 em construção · ✅ pronto

## Ordem de construção (proposta de 21/11)
- **Ordem atual:** ver "Situação em 25/11/2026 e como seguir" no topo. Ordem antiga (23/11): B1 ✅ → loja solar ✅ → B4 agenda ✅ → C custos e relatórios → B2/B3 (kits ligados às peças, materiais, PDF, baixa na conclusão da instalação). S1 já; S2–S4 antes do go-live.

1. **Base:** ensaio do banco do zero → testes automáticos (G) → LGPD, trocas e garantia (F).
2. **Loja e atendimento (A):** entrada Solar × Mobilidade, loja sugerida e confirmada, WhatsApp com o nome da loja.
3. **Custos e relatórios (C):** custo médio, valor do estoque, lucro e exportações. Vem antes do Solar porque kits e
   materiais de instalação usam custo.
4. **Energia solar (B):** orçamento com conta de luz, perguntas configuráveis, kits, materiais e PDF.
5. **Comunicação e alcance (F):** e-mails transacionais, sitemap/robots/prévias, ícone, analytics, alerta de erros.
6. **Onboarding (E).**
7. **Cursos (D).**
8. **Nota fiscal (J)**: antes do go-live se a loja for vender pelo site desde o primeiro dia.
9. **Qualidade no PR (K)** e **métricas (L)**: K é pequeno e pode entrar a qualquer momento; L junto com o analytics (F).
10. **Documentação de cada parte do sistema (I)** — por último.

---

## A. Marca e estrutura do site

### A1. Binho, IntellSolar e IntellMotors ✅
- **Um site só, com duas áreas** (Solar e Mobilidade): mesma conta de cliente, mesmo carrinho e mesmo painel.
- **Binho com menos peso no atendimento:** o selo **"Escolha do Binho"** continua (forte na Mobilidade). Sai o
  **"Fale com o Binho"**: o botão flutuante e os botões de WhatsApp passam a mostrar **o nome da loja**
  ("Fale com a Intell Presidente Venceslau") com a **logo da Intell** (decidido em 22/11), sem parecer que a conversa é com ele.

### A2. Alternar entre Solar e Mobilidade ✅
- **Feito em 24/11/2026 (visual por área):** cor de marca por área (Mobilidade azul, Solar laranja; texto sobre a marca e
  ponta das barrinhas seguem a área); troca de área em tela cheia, sem texto: um sol geométrico (Solar) ou um raio de duas
  peças (Mobilidade) se monta enquanto a página carrega e se desmonta quando ela fica pronta. Banner na largura toda foi
  testado e descartado (voltou para a coluna central).
- **Feito em 23/11/2026 (noite):** troca de área com camada de transição (ícone e nome da área até a página ficar pronta),
  homes pré-carregadas, dica "Novo: troque aqui…" (uma vez só) e chamadas cruzadas entre as áreas (fim das homes, rodapé,
  página do produto, pedido pago e orçamento enviado).
- **Concluído em 23/11/2026:** primeira visita em UMA tela com 2 passos ("O que você procura?" → "Onde você está?"); quem chega
  por uma página da área (ex.: /energia-solar ou um kit) pula o passo 1. Lojas reais no banco de desenvolvimento: Presidente
  Epitácio cadastrada (sem "Vende pelo site" até ter estoque e áreas de entrega); faltam horários, CEP/mapa de Epitácio e
  conferir o WhatsApp da Bataguassu ((67) 9615-4540 parece sem o 9). Na produção, tudo do zero (GO-LIVE).
- **Feito em 23/11/2026:** chave [☀️ Energia solar | 🛵 Mobilidade] no topo (pílula que desliza; no celular, linha própria
  embaixo do logo); menu, catálogo, busca, WhatsApp e logo mudam com a área; categoria com área (painel); home solar com cara
  de loja (vitrine com abas de kits, "orçamento em 1 minuto", prateleiras, banners da área, como funciona, perguntas, lojas
  com WhatsApp de solar); banners por área (0055); WhatsApp de energia solar por loja (0054).
- **Falta (próxima branch):** primeira visita em UMA tela com 2 passos (área → loja); cadastrar as lojas reais no banco de
  desenvolvimento (Epitácio, Bataguassu real, WhatsApp de solar de cada uma).
- **Decidido:** do site antigo (intellsolarmotors.com.br) só entram números, obras e depoimentos que a loja CONFIRMAR
  (o antigo tinha textos de modelo: "500+ projetos", ISO, obras em outras cidades); "economia garantida" não entra (CDC).
- **Chave no topo do site** para alternar entre as áreas (menu, cores e home mudam conforme a área).
- **Primeira visita pelo endereço principal:** tela de escolha com as duas áreas lado a lado ("Energia solar" ou
  "Mobilidade elétrica"); a escolha fica lembrada.
- A detalhar: o que é comum às duas áreas (conta, carrinho, rodapé) e o que muda (catálogo, home, banners, cores).

### A3. Loja selecionada e WhatsApp ✅
- **Decidido em 22/11 (2ª rodada):** hoje o site NÃO pergunta a loja (usa a principal sem avisar). Com 2+ lojas no site:
  **janela "Onde você está?" na primeira visita** (CEP, "Usar minha localização" ou lista de lojas; dá para fechar com
  "Só olhando"). A loja precisa estar **confirmada pelo cliente** antes de **pôr na sacola**, de **abrir o WhatsApp** e do
  **checkout**. Nada é enviado nem finalizado sem loja confirmada.
- **Como sugerir:** pelo **CEP** (usa as áreas atendidas de cada loja) → pela **localização** do aparelho (precisa da
  latitude/longitude de cada loja: campo novo em Painel → Lojas) → se nada achar, a **lista das lojas**.
- **Construção:** (1) M1 + A1; (2) A3a janela da 1ª visita (CEP e lista) + confirmações; (3) A3b localização.
  A2 (entrada Solar × Mobilidade) fica para junto do item B, quando a área Solar tiver conteúdo.
- Deixar claro em todo o site de qual loja é o estoque mostrado.

---

### A4. Painel separado por área ✅
- **Feito em 24/11/2026:** chave [☀️ Solar | 🛵 Mobilidade | ⚙️ Geral] na lateral (no celular, embaixo do logo); menu e barra de
  baixo do celular só com a área escolhida; a área segue a página aberta (um aviso que abre um pedido leva para Mobilidade);
  bolinha vermelha na área escondida que tem pendência; Kits, Categorias e Banners filtrados pela área (subir/descer troca só
  com o vizinho da mesma tela); tela inicial de Solar (novos, em análise, enviados, fechados em 30 dias, agenda da semana) e de
  Geral (chamados e atalhos); Agenda aparece só para quem tem a área no cargo ou foi escalado.
- ~~**Falta:** em "Banners da home solar" ainda aparecem os destaques e a janela da home de mobilidade.~~ Resolvido em 17/12
  (a janela já tinha saído; os destaques agora são por área).
- **Decidido em 23/11/2026 (enquete):** chave no topo do menu do painel **[☀️ Solar | 🛵 Mobilidade | ⚙️ Geral]**; o menu
  mostra só a área escolhida, e a tela inicial mostra os números dela (solar: leads novos e instalações de hoje;
  mobilidade: pedidos para separar e estoque baixo).
- **Solar:** orçamentos, agenda, kits, perguntas do formulário, banners da home solar. **Mobilidade:** pedidos, produtos,
  categorias, estoque, cupons, liberação de vendas, banners da home. **Geral:** clientes, suporte, lojas, áreas atendidas,
  equipe e cargos, configurações, notificações.
- **Cargos:** quem só tem permissões de uma área nem vê a chave (o painel já abre na área dele). **Multiloja:** o seletor
  de loja continua no topo, valendo para as três áreas.

### B2. Kit montado com peças
- **Parte 1 feita em 24/11/2026 ✅:** peças fora do site (0058), ficha da peça por tipo, Peças e materiais no menu Solar,
  composição do kit com ficha calculada e recálculo quando a peça muda.
- **Parte 2 feita em 25/11/2026 ✅:** página do kit (o que vem no kit, produção por região e por loja, ficha e garantia das
  peças; 0063) e kit ligado ao estoque (dá para montar, custo e margem, reserva e baixa; 0064). Documentos (PDF) das peças
  ficam para depois.
- **Próximas partes:** 3) calculadora "qual kit
  serve para mim" com economia estimada, faixas de consumo, sol da cidade do cliente e tarifa; 4) perguntas por tipo
  de kit. Tipos de peça: confirmar com a loja (bateria? off-grid?).

### Decisões de 23 e 24/11/2026 (registradas antes de construir)
- **Homologação:** a Intell NÃO faz. Saiu o passo "Ligação na distribuidora" da home solar e o tipo "Homologação" das
  opções da agenda (os compromissos antigos desse tipo continuam aparecendo).
- **Promessas da home solar para confirmar com a loja:** "Equipe da loja faz a instalação completa" (ou é terceirizada?),
  "acompanhamento" e "suporte depois da instalação", "Loja física, equipe própria", "orçamento final combinado pelo
  WhatsApp". Do site antigo: "reduza até 95%" e "orçamento gratuito". Só ficam no site se a loja confirmar.
- **Página do kit (entra no B2):** kits por faixa de consumo ("Quanto você gasta de luz?" 200, 300, 500 kWh/mês…),
  perguntas frequentes por tipo de kit (cadastradas no painel) e geração estimada na cidade do CLIENTE (pela localização
  ou pelo CEP; sol da cidade por um serviço público de irradiação, como o NASA POWER, guardado por cidade), sempre como
  estimativa. Em aberto: o que o Eduardo quis dizer sobre a calculadora e se o kit montado com peças continua no B2.
- **Relatórios (entram no C):** item "Relatórios" em cada área do painel (Solar: funil de orçamentos, tempo até o primeiro
  atendimento, resultado por vendedor e cidade, instalações; Mobilidade: vendas, receita, ticket médio, mais vendidos,
  estoque parado, cupons, Pix × cartão) e "Relatório geral" em Geral (empresa toda, comparação entre lojas, equipe,
  suporte). Seguem o seletor de loja e exportam para planilha. Permissões: "Relatórios" e, separada, "Ver custo e
  margem". Para medir o faturamento da Solar, o pedido fechado precisa de um campo "valor fechado".
- **Avaliações do Google:** pela API oficial (nota, total e até 5 avaliações por loja, atualizadas 1 vez por dia),
  junto com o Google Cloud da loja (go-live).
- **Ordem combinada:** visual por área → B2 (kit e página do kit) → C (custos e relatórios).

## B. Energia solar

### B1. Orçamento de energia solar pelo site ✅
- **Feito em 23/11/2026:** formulário sem login (conta de luz em arquivo PRIVADO, foto OU valor/consumo, perguntas por tipo de
  imóvel, loja confirmada, até 3 pedidos por WhatsApp em 24 h, kit escolhido); painel Energia solar (leads: novo → em análise
  → enviado → fechado/não fechou; conta por link de 10 min; assumir; anotação; WhatsApp do cliente); lead cadastrado pelo
  vendedor; perguntas configuráveis; área "Energia solar" nos cargos; aviso no celular; LGPD. Migrations 0051 a 0053.
- **Decidido:** a venda de energia solar SEMPRE fecha no WhatsApp com o vendedor; o painel guarda o lead, feche ou não.
  A mensagem leva o link do pedido no painel (não um link aberto da conta de luz: LGPD).
- **Painel + WhatsApp:** o pedido fica salvo no painel com status (novo, em análise, enviado, fechado) e a foto da
  conta de luz; o WhatsApp da loja abre com o resumo e o **link da foto** (o link do WhatsApp não leva arquivo).
- **Campos:** nome, WhatsApp, cidade, foto da conta de luz, consumo e valor da conta, endereço da instalação, tipo de
  imóvel e telhado, **objetivo** (ex.: instalar ar-condicionado, aumentar o número de aparelhos, já tem
  ar-condicionado hoje?).
- **Perguntas configuráveis pelo painel, por tipo de cliente:** para todos, só rural, só comércio, só residência…
- A detalhar: tipos de resposta (escolha, texto, número, sim/não), loja que recebe (a selecionada, A3).

### B2. Kits de energia solar 🚧 (partes 1 e 2 ✅ em 24 e 25/11; partes 3 e 4 a fazer)
- **Feito em 23/11/2026 (vitrine):** kit = produto de categoria Energia solar, sempre "só orçamento" (sem sacola, nunca
  esgotado), ficha própria (kWp, kWh/mês, placas, potência da placa, inversor, m²), "a partir de R$", botão "Pedir orçamento
  deste kit" (formulário com o kit escolhido). Um produto por tamanho de kit.
- **Decidido:** a loja vende a INSTALAÇÃO COMPLETA, não material avulso. Placas, inversores e estruturas não aparecem no site:
  entram depois do C como peças/materiais do estoque (composição do kit, custo, baixa por peça na instalação).
- **Só orçamento:** o kit aparece com fotos, ficha técnica e "a partir de R$"; o botão abre o orçamento (B1).
- **Kit = conjunto de itens do estoque** (painéis, inversor, estrutura…). Vender/instalar um kit **baixa cada peça**
  do estoque; a disponibilidade do kit = quantos dá para montar com as peças da loja.

### B3. Materiais de instalação (não vendidos no site) ✅ (entregue em 07 e 08/12; conferido em 17/12, com custo e margem no orçamento)
- Cadastro de materiais com estoque e custo, que **não aparecem no site**.
- **Orçamento final montado no painel:** kit + materiais + mão de obra + margem → **gera PDF** com a marca para
  mandar no WhatsApp.
- Feito: a instalação concluída baixa os materiais do estoque (0067); PDF da proposta (08/12); custo estimado e margem no orçamento (17/12).

### B4. Agenda de instalação ✅
- **Feito em 23/11/2026:** Painel → Agenda (semana, mês e lista no celular; "Só os meus"); compromissos de visita técnica,
  instalação, manutenção e homologação, por loja, com cliente, endereço, duração e equipe escalada (equipe do painel);
  "Agendar visita técnica / instalação" a partir do lead solar (dados preenchidos); status agendado → em andamento →
  concluído / cancelado (o instalador escalado também muda, mas não a data); remarcar conta quantas vezes; avisos no celular
  para quem é escalado, remarcado e cancelado; lembrete da véspera às 18h (pg_cron); "Avisar o cliente no WhatsApp" com
  a mensagem pronta. Área "Agenda" nos cargos. Migration 0057.
- **Feito em 25/11/2026:** baixa das peças do kit ao concluir a instalação (0064), com reserva no Fechado. Baixa dos materiais avulsos: feita com o 0067 (conferida em 17/12).
- **Registrado em 23/11/2026:** quando o lead vira "Fechado", aparece "Agendar instalação". Calendário no painel (semana e mês),
  por loja e equipe: data, horário, endereço, responsáveis, status (agendada → em andamento → concluída / remarcada), aviso
  no celular e lembrete no dia anterior. Visita técnica antes do orçamento também pode entrar.
- Na conclusão, baixa das peças do kit e dos materiais (liga com B2/B3, depois do C). Começa só no painel; Google Agenda depois.

---

## C. Gestão e números

### C1. Custo de compra, valor do estoque e lucro ✅ (25/11/2026: 0059, 0060 e relatórios; falta a data da compra opcional e confirmar o regime com o contador)
- **Padrão de mercado: custo médio ponderado, por loja** (aceito pelo fisco; UEPS é proibido no Brasil; PEPS fica de fora
  por ser mais trabalhoso).
- **Custo da unidade** = preço pago − descontos + frete + seguro + impostos **não recuperáveis** + outras despesas de
  aquisição (ex.: taxa de importação, montagem antes de vender). Campos na **entrada de estoque**, com **data da
  compra opcional**.
- **Transferência entre lojas leva o custo junto.**
- Telas: valor do estoque hoje (por loja e total), lucro e margem por venda, produto, categoria e loja.
- Confirmar com o contador: regime tributário (no Simples, em geral o ICMS da compra entra no custo).

### C2. Exportar relatórios ✅ (permissão 0083 e números 0084, 17/12)
- **Tudo que for relatório pode ser exportado**, em **mais de um formato** (planilha Excel/CSV e PDF):
  vendas, lucro e margem, estoque e valor, movimentações (e os que surgirem).
- Filtros: período e loja (respeitando as lojas de cada pessoa).
- ✅ **Nova permissão no cargo: "Exportar"** (em Equipe e cargos), por área (vendas, solar, planilha de clientes).
- ✅ Relatórios exporta planilha (CSV) e imprime/salva PDF, agora com valor do estoque, estoque parado e movimentações
  (17/12, item 7); Clientes exporta planilha. Excel (.xlsx) próprio não foi feito: o CSV abre no Excel.

---

## D. Cursos 📐

- Área pública de cursos (ex.: trânsito e segurança para quem roda de autopropelido), cadastrados pelo painel.
- **Aulas:** vídeo **enviado ao site** (otimizado no navegador antes de subir, como já é feito com os vídeos de
  produto, e guardado no Supabase), **texto e imagens**, **prova/quiz e certificado** em PDF.
- **Acesso livre, login opcional:** qualquer um assiste; com conta, salva o progresso e libera o certificado.
- **Anúncios no fim de cada aula/curso:** produto recomendado (escolhido no painel ou pelo perfil), cupom de desconto,
  banner da loja.
- **Perfil** (já tem veículo autopropelido? idade, sexo…) só com **consentimento claro** e finalidade explicada (LGPD).
- A detalhar: tamanho máximo e qualidade dos vídeos (custo de banda no Supabase), modelo do certificado.

---

## E. Onboarding 📐

Entram os três:
1. **Primeiro uso do superadmin:** assistente com dados da loja, Pix e parcelas, áreas de entrega, primeiro produto e
   equipe; pode pular e retomar. Casa com o go-live num banco novo.
2. **Equipe nova no painel:** tour das telas conforme o cargo.
3. **Visitante do site:** tela de escolha Solar × Mobilidade (A2) + loja sugerida (A3) + dicas de como comprar e test drive.

---

## F. Antes do go-live (fundação)

| Item | Situação |
|---|---|
| Ensaio do banco do zero (todas as migrations num projeto vazio) | ✅ 22/11: 45 migrations ok; achou e corrigiu cargos ausentes (`0046`) |
| Política de privacidade e termos de uso (LGPD), aceite no cadastro | ✅ 08/12: páginas e aceite prontos (versão 1); falta a revisão do jurídico |
| Página de trocas, devoluções e garantia (7 dias de arrependimento em compra online) | ✅ 08/12 (`/trocas-e-devolucoes`, `/garantia`) |
| E-mails transacionais (pedido, pagamento, entrega, liberação, avise-me sem conta) | 💭 dá para desenvolver antes do domínio |
| `sitemap.xml`, `robots.txt`, prévia ao compartilhar (WhatsApp/Instagram) | ✅ 08/12 |
| Ícone da aba com o sol da logo | ✅ 09/12 |
| Analytics (visitas, conversão, origem) e aviso de cookies | 💭 |
| Alerta de erros (checkout que falha, função que cai) | ✅ 08/12 (migration 0075) |
| Telas de detalhe e cadastro do painel no celular | 💭 |
| Push da equipe: só configuração (chaves novas) | ver `GO-LIVE.md` seção 6 |

### F1. LGPD, trocas e garantia 📐

> Decidido por enquete em 22/11. Os textos finais (Política de privacidade e Termos de uso) passam pelo jurídico da loja
> antes de publicar; o sistema guarda a versão aceita.

- **Aceite dos Termos de uso e da Política de privacidade:** caixinha obrigatória **no cadastro**, com links para os dois
  textos; registrar **quando** e **qual versão** foi aceita. No checkout, só um lembrete com os links.
- **Nova versão dos textos:** quem já tem conta vê "Atualizamos nossos termos" (com o resumo do que mudou) no próximo
  login ou checkout e aceita de novo.
- **Ofertas e novidades (WhatsApp/e-mail):** caixinha **separada e desmarcada** ("Quero receber ofertas"); quem não marcar
  só recebe mensagens do pedido; dá para desmarcar a qualquer momento em Minha conta.
- **Direitos do titular, em Minha conta:** "Baixar meus dados" (arquivo com cadastro, endereços, pedidos e chamados) e
  "Excluir minha conta" (com confirmação). Na exclusão, os pedidos continuam guardados **sem dados pessoais** pelo prazo
  fiscal; o resto é apagado.
- **Cookies:** barra discreta na primeira visita com **Aceitar** e **Recusar**. Essenciais (login, sacola, loja escolhida)
  sempre funcionam; **analytics só liga depois do Aceitar**. A escolha fica guardada e pode ser mudada no rodapé.
- **Canal de privacidade (encarregado):** **e-mail próprio** (ex.: privacidade@dominio), com o nome do responsável na
  Política. Definir junto com o domínio (GO-LIVE).
- **Trocas e devoluções:** **o mínimo da lei**: 7 dias de arrependimento em compra online (dinheiro de volta, inclusive
  frete) e troca ou conserto por defeito dentro da garantia. Página própria, em linguagem simples.
- **Garantia:** **varia por produto**: campo "garantia" no cadastro do produto (ex.: "12 meses motor, 6 meses bateria"),
  mostrado na página do produto; a página de Garantia explica a regra geral (garantia legal de 90 dias para duráveis +
  a do fabricante/loja) e como acionar (chamado de Garantia no site).
- **Páginas novas:** `/privacidade`, `/termos`, `/trocas-e-devolucoes`, `/garantia`, com links no rodapé.
- **Andamento:** ✅ (a1, 22/11) textos-rascunho em `docs/legal/` + as 4 páginas lendo esses arquivos + rodapé.
  ✅ (a2, 22/11) garantia: `0047` (products.warranty + store_settings.default_warranty, começa com "12 meses"),
  campo no cadastro do produto e em Configurações; a página do produto mostra a do produto ou a padrão.
  ✅ (b1, 22/11) aceite: `0048` (profiles.legal_version/legal_accepted_at/marketing_opt_in + histórico
  `legal_acceptances`, que só o servidor escreve); caixinhas no cadastro; `/aceitar-termos` ao entrar (e-mail e Google)
  e antes do checkout; versão vigente em `src/lib/legal-version.ts`, conferida por teste contra `docs/legal/`.
  ✅ (b2, 22/11) barra de cookies (`src/components/store/cookie-bar.tsx`, no rodapé): Recusar/Aceitar com o mesmo peso,
  escolha no cookie `intell_cookies` por 6 meses, link "Cookies" no rodapé reabre; analytics deve checar
  `analyticsAllowed()` (`src/lib/cookie-consent.ts`) antes de carregar.
  ✅ (b3, 22/11) Minha conta → Privacidade: ofertas liga/desliga, "Baixar meus dados" (`/conta/meus-dados`, .json) e
  "Excluir minha conta" (digitar EXCLUIR; bloqueada com pedido em andamento e para contas da equipe). `0049`
  (profiles.deleted_at). Exclusão em `src/lib/account-deletion.ts`: apaga carrinho, avise-me, newsletter, notificações,
  push, liberações pendentes e o cadastro; chamados ficam sem contato; pedidos e aceites ficam (obrigação legal);
  login desativado (e-mail trocado + exclusão suave do Auth).
  **F1 concluído no código.** Pendências fora do código: revisão jurídica dos textos (`docs/legal/`) e prazo de guarda
  dos pedidos depois da exclusão da conta [REVISAR].
- **Falta da loja:** razão social, CNPJ e endereço da empresa para os textos; e-mail de privacidade; nome do responsável.

## G. Testes automáticos ✅ (passos 1–4 prontos em 22/11; passo 5, Playwright, pronto em 17/12)

> Decidido por enquete em 22/11 e ajustado no mesmo dia: **Vitest + Playwright numa pipeline do GitHub Actions**,
> construídos em blocos para colar no terminal (mesmo formato do resto do projeto). Sem pgTAP e sem depender de Docker
> no Mac: localmente os testes de banco usam um projeto Supabase só de testes; no GitHub, um Supabase local montado do
> zero a cada execução.

**Duas ferramentas, três tipos de teste:**

| Tipo | Ferramenta | Pasta | Banco no Mac | Banco no GitHub Actions |
|---|---|---|---|---|
| Funções do código (preço, parcelas, Pix, frete por CEP, datas) | Vitest | `tests/unit/` | nenhum | nenhum |
| Regras do banco (gatilhos, funções, permissões/RLS) | Vitest | `tests/db/` | projeto `intellmotors-testes` (São Paulo) | Supabase local do zero (46+ migrations) |
| Telas de ponta a ponta (site e painel) | Playwright | `tests/e2e/` | projeto `intellmotors-testes` | Supabase local do zero |

- **Nunca** rodar testes no banco de desenvolvimento (`bhmorbmeiedtaltiabyy`) nem no de produção. As variáveis dos testes
  ficam num arquivo próprio (`.env.test.local`, fora do git).
- Cada teste de banco **cria os próprios dados e limpa no fim** (lojas, produtos e pessoas com prefixo `teste-`).
- **Mercado Pago simulado** (sem credenciais e sem chamada real).
- Como a pipeline monta o banco do zero, **toda execução também é um ensaio das migrations**.

**Áreas e casos mínimos (as quatro entram):**
- **Estoque e transferência:** entrada, ajuste por contagem, reserva no checkout, baixa ao pagar, devolução ao expirar ou
  cancelar; saldo nunca negativo nem abaixo do reservado; transferência move o disponível de A para B, total não muda,
  recusa reservado, recusa origem = destino e destino inativo; avise-me dispara quando a loja volta a ter estoque.
- **Checkout e entrega:** preço com e sem promoção, desconto do Pix, parcelas e parcela mínima, cupom percentual e fixo
  (validade, limite de uso, mínimo), as três situações de entrega (dentro da área, fora → pedido de liberação, retirada),
  pedido sempre ligado à loja escolhida e baixando o estoque dela.
- **Permissões:** cada cargo só lê/escreve os módulos que tem; cada pessoa só vê e mexe nas suas lojas; gerente só lê nas
  lojas onde não é dono (0037); cliente só vê os próprios pedidos, endereços e chamados; visitante não lê nada privado.
- **Pagamento e expiração:** pedido pago muda status e baixa estoque uma vez só (webhook repetido não baixa de novo);
  pedido não pago expira na rotina `expire-stale-orders` e devolve a reserva; reconciliação marca pago o que o Mercado
  Pago aprovou.

**Telas de ponta a ponta (primeiros roteiros):** navegar e buscar; trocar de loja; sacola → checkout → gerar Pix (simulado);
login do painel por cargo; Estoque → Transferir; tamanho de computador e de celular (390 px).

**Pipeline (GitHub Actions):** a cada push e Pull Request: instala, roda os testes de funções, sobe o Supabase local do
zero, roda os testes de banco, faz o build e roda o Playwright; marca ✅/❌. **Falhou → bloqueia o merge na `main`**
(proteção de branch: em repositório privado exige GitHub pago; sem ele, só marca ❌).

**Ordem de construção:**
1. ✅ Vitest + testes de funções (sem banco): 45 testes (22/11).
2. ✅ Projeto `intellmotors-testes` (São Paulo) + testes de banco de estoque e transferência: 9 testes (22/11).
3. ✅ Pipeline no GitHub Actions (`.github/workflows/testes.yml`): verde de primeira em 22/11. O `seed.sql` deixou de
   criar os cargos (vêm da `0046`).
4. ✅ Testes de banco (22/11): checkout e entrega (18), permissões (14), pagamento e expiração (7). Total de banco: 48;
   com as funções, **93 testes** a cada push. Pendente nesta área: a decisão do webhook/reconciliação do Mercado Pago
   roda na Edge Function (Deno); separar essa lógica num arquivo testável e cobrir (aprovado, valor menor, pagou depois
   de expirar).
5. Playwright: roteiros de ponta a ponta, local e na pipeline.
6. Proteção de branch (se houver GitHub pago) e instruções no `README.md`.

**Pronto quando:** tudo roda no Mac e no GitHub; cada área tem os casos mínimos; um bug proposital (ex.: deixar a
transferência passar do disponível) deixa o teste vermelho; o `README.md` explica como rodar.

## I. Documentação e ajuda 💭

Pedido em 22/11 (fim da fila, junto com o onboarding do item E): documentação de cada parte do sistema, para três públicos.

**1. Desenvolvedor**
- **API (Swagger / OpenAPI):** o projeto quase não tem API clássica: as telas usam Server Actions (sem endereço público).
  Entram no Swagger os endereços chamados por outros sistemas: Edge Functions `mp-create-payment`, `mp-webhook`
  (Mercado Pago), `mp-reconcile` (rotina) e as rotas `/api/push/dispatch` (banco) e `/auth/callback`: entrada, saída,
  autenticação, erros. A API do banco (tabelas e funções como `checkout_quote`, `create_order`, `transfer_stock`) vem da
  especificação OpenAPI que o próprio Supabase gera. Mostrar numa página de referência (Swagger UI ou Scalar).
- **Backend:** tabelas, funções, gatilhos, rotinas automáticas (cron), permissões (RLS) e o porquê de cada migration,
  organizado por assunto (estoque, checkout, pagamento, lojas, equipe), e não por número de migration.
- **Frontend:** telas do site e do painel, componentes, fluxos (compra, liberação, suporte) e de onde vem cada dado.

**2. Dono da loja e equipe**
- **Central de ajuda dentro do painel**, com busca: artigos curtos **por tarefa** ("como transfiro estoque", "como libero
  uma venda fora da área", "como cadastro um produto com variações"), com prints e o que cada cargo pode fazer.
- Ligada ao **onboarding** (item E): as telas de primeiro uso apontam para os artigos.

**3. Cliente**
- **Página de Ajuda no site:** perguntas frequentes sobre pedido, pagamento, entrega, retirada, troca e garantia (ligada a
  `/trocas-e-devolucoes` e `/garantia`).

**Depois:** um **assistente** que responde dúvidas em linguagem natural (equipe e clientes) usando os artigos da central
como base, respondendo só com o que está documentado.

- Perguntas (fazer quando chegar a vez): ferramenta da página de API (Swagger UI × Scalar)? Os artigos da central ficam em
  arquivos no projeto (versionados, como `docs/legal`) ou editáveis pelo painel? Prints automáticos (Playwright) ou manuais?
  O assistente atende só a equipe, ou também os clientes no site?

## J. Nota fiscal 💭

Emitir nota fiscal das vendas (pedido pago → nota emitida e enviada ao cliente), por loja.
- Hoje: não existe; estava em "Depois do go-live" sem decisão.
- Caminho comum: um serviço emissor (API de NF-e/NFC-e/NFS-e) chamado quando o pedido vira "pago" ou "entregue"; o
  sistema guarda o número, a chave e o PDF (DANFE) e mostra no pedido e no e-mail do cliente.
- Perguntas (fazer quando chegar a vez): regime tributário e CNPJ de cada loja (cada loja emite a sua?); NF-e (produto),
  NFC-e (consumidor no balcão) e/ou NFS-e (instalação solar, assistência técnica)? Quem já faz a contabilidade e que
  sistema usa hoje? Emitir automático ao pagar, ou a equipe confere e clica? Certificado digital A1 já existe?
- Depende de: dados reais da empresa (GO-LIVE), contador da loja. Liga com C (custos, impostos da compra) e com o Solar
  (B3: orçamento de instalação = serviço).

## K. Qualidade no Pull Request (IA, commits e comentários automáticos) 💭

- **Revisão automática por IA em cada PR**, de preferência gratuita: comenta riscos, bugs prováveis e pontos de atenção
  antes do merge. Candidatos a comparar quando chegar a vez (planos e limites mudam, conferir na hora): ferramentas de
  revisão que se instalam como app do GitHub com plano gratuito, ou uma Action do GitHub com um modelo de IA (custo por uso).
- **Commits padronizados** (Conventional Commits: `feat:`, `fix:`, `docs:`…) com **Commitizen** (assistente que monta
  a mensagem) + **commitlint** e **husky** (recusa commit fora do padrão).
- **Comentário automático no PR:** resumo do que mudou, migrations novas, resultado dos testes e o link da prévia da
  Vercel; e, com os commits padronizados, **changelog / notas de versão** geradas sozinhas.
- Liga com G (pipeline): o comentário pode trazer quantos testes rodaram e se alguma migration nova entrou.
- Perguntas (fazer quando chegar a vez): a IA só comenta, ou também pode bloquear o merge? Mensagens de commit em
  português ou inglês? Quer changelog visível para o dono da loja ("o que mudou no sistema")?

## L. Medição de métricas 💭

- **Mapa de calor e onde o cliente desiste (23/11):** ferramenta gratuita, ligada SÓ para quem aceitou os cookies
  (analyticsAllowed(), barra de cookies do F1), escondendo das gravações tudo o que é pessoal (CPF, endereço, cartão).
  Opções: **PostHog** (sugerida: funis "viu → sacola → pagou", gravações, mapa de calor; grátis até 1 milhão de eventos e
  5 mil gravações por mês; dados por 1 ano; limite de cobrança) ou **Microsoft Clarity** (mapa de calor e gravações sem
  limite e sem plano pago; dados por 30 dias; apagar os dados de uma pessoa exige apagar o projeto). Decidir por enquete.

Painel de números para acompanhar a loja e o sistema.
- **Negócio:** vendas, ticket médio, conversão (visita → sacola → checkout → pago), abandono de carrinho, produtos mais
  vistos x mais vendidos, origem dos clientes (Instagram, Google, WhatsApp), por loja e por período.
- **Sistema:** velocidade das páginas (Web Vitals), erros por tela, checkouts que falharam, tempo de resposta do banco.
- Liga com: F (analytics e alerta de erros; só depois do "Aceitar" dos cookies), C2 (relatórios exportáveis) e
  D (perfil dos alunos dos cursos).
- Perguntas (fazer quando chegar a vez): quais 5 números o dono quer ver todo dia? Dentro do painel (Dashboard) ou numa
  ferramenta externa? Metas por loja? Alertas (ex.: "nenhuma venda hoje até as 15h", "checkout com erro")?

## S. Segurança (sem custo) 📐

Registrado em 23/11. Já feito: regras de acesso (RLS) em todas as tabelas com testes de permissão, preços calculados no
servidor, cargos com permissões e registro de quem fez o quê (audit_log), dependências atualizadas, direitos da LGPD.

### S1. Contas e verificação em duas etapas (sem código; dá para começar já)
- Duas etapas em GitHub, Vercel, Supabase, Mercado Pago, Google, e-mail e, depois, no registro do domínio.
- Gerenciador de senhas (ex.: Bitwarden, gratuito) e uma senha diferente por serviço.
- Só quem precisa tem acesso a cada conta; ao sair alguém da equipe, tirar o acesso no mesmo dia.
- Vale também para as contas NOVAS da loja no go-live (docs/GO-LIVE.md).

### S2. Login e clientes
- ✅ **16/12/2026:** proteção contra robôs (Cloudflare Turnstile) no login da loja e do painel, cadastro, "esqueci a senha" e
  convite. Ligar em produção pelo GO-LIVE (seção 7).
- Verificação em duas etapas obrigatória para a equipe no painel (código de aplicativo autenticador, Supabase).
- Senha mínima mais forte no cadastro.

### S3. Site
- Cabeçalhos de segurança no next.config.ts (impedir que outra página abra o site escondido, limitar scripts, HTTPS sempre).
- Firewall da Vercel (gratuito): proteção contra sobrecarga automática; no Hobby, até 3 regras próprias, 1 delas de
  limite de acessos (ex.: login e checkout).

### S4. Revisão antes do go-live
- Security Advisor do Supabase (painel) sem alertas.
- Conferir que o webhook do Mercado Pago valida a assinatura (só o Mercado Pago marca pedido como pago).
- Revisar uploads do painel (tipos e tamanhos de arquivo).

### S5. Backup
- O plano gratuito do Supabase não guarda cópias ("No backups" no painel). Cópia automática semanal pelo GitHub Actions,
  CRIPTOGRAFADA (tem dados de clientes), com teste de restauração.

### S6. Vigilância e incidente
- Alertas de dependências com falha no GitHub e análise de código gratuita na pipeline.
- Aviso de erros do site (já previsto em "comunicação e alcance").
- Roteiro do que fazer se algo vazar (LGPD: comunicar a ANPD e os clientes afetados), ligado ao encarregado de privacidade.

**Atenção (custo obrigatório, já previsto no GO-LIVE):** o plano Hobby da Vercel é para uso pessoal e não comercial;
para vender, a produção precisa da Vercel Pro da loja.

**Ordem sugerida:** S1 já; S2 a S4 antes do go-live, intercalados com o item C; S5 e S6 até o go-live.

## W. WhatsApp automático (API oficial da Meta) 📐

Registrado em 23/11/2026. Hoje os avisos ao CLIENTE são "mensagem pronta" (o vendedor toca e envia, grátis); os da equipe são
notificações no celular (push, grátis). Automático para o cliente só pela API oficial do WhatsApp Business:
- Paga por mensagem: templates (o que a empresa inicia: confirmação, lembrete, "pagamento aprovado") são cobrados; desde
  01/10/2026 até os templates de serviço com a conversa aberta. Grátis: 1.000 respostas/mês por número, dentro de 24 h
  depois de o cliente escrever. Referência de custo no Brasil: cerca de US$ 0,0068 por mensagem de serviço.
- Exige: conta Business verificada, número dedicado e modelos de mensagem aprovados pela Meta.
- NÃO usar programas "gratuitos" que imitam o WhatsApp Web: violam as regras e o número da loja pode ser bloqueado.
- Usos: confirmação e lembrete de agendamento (B4), instalação concluída, pedido pago e saiu para entrega.

## M. Ajustes rápidos 💭

Coisas pequenas, que podem entrar a qualquer momento (entre itens grandes), cada uma com teste.

### M1. Produtos esgotados aparecendo em destaque ✅
Produto sem estoque continua nos destaques da home (ex.: "Ofertas da semana", "Escolha do Binho", carrosséis), ocupando
espaço de vitrine com algo que o cliente não consegue comprar.
- A conferir no código: quais blocos da home e do site usam "destaque" (featured_products, binho_pick, promoções) e se
  consideram o estoque **da loja escolhida** (multiloja) ou o da principal.
- **Decidido em 22/11:** esgotado **some da vitrine** (destaques, ofertas, Escolha do Binho) enquanto estiver sem estoque
  **na loja escolhida** e volta sozinho ao repor; continua no catálogo e na busca. Entra junto com o item A (passo 1).
- Teste: produto em destaque com estoque zero na loja escolhida não aparece (ou aparece no fim, conforme a decisão).

### M2. Atualizar para o Next.js 16 (manutenção)
Em 22/11, `npm audit`: de 9 avisos, 7 foram corrigidos sem mudar versão principal (next 15.5.28 → 15.5.29, sharp
0.33.5 → 0.35.5, minimatch). Sobrou o **postcss embutido no Next 15** (aviso "alto"), que só sai no Next 16.
- Risco prático baixo: o postcss só roda no build, lendo o CSS do próprio projeto.
- A migração muda versão principal: ler o guia de atualização do Next 16, rodar os 116 testes, o build, e conferir as
  telas principais (ideal: com os testes de tela do Playwright prontos, item G passo 5).
  - **Primeiro roteiro a automatizar (23/11):** checkout sem loja confirmada volta para a sacola com a janela
    "Confirme a sua loja" e, depois de confirmar, segue para o checkout (testado à mão no ar em 23/11: OK). Também:
    "Adicionar à sacola" e WhatsApp sem loja confirmada abrem a janela; 1ª visita mostra uma janela de cada vez
    (story → "Onde você está?" → cookies). Precisa de uma conta de cliente só para testes.
- O sharp é usado no código em `opengraph-image.tsx` (prévia ao compartilhar produto) e em `pwa/app-icon` (ícone do
  app); conferir as duas imagens a cada atualização dele.

### M3. Código aleatório nos pedidos da loja 📐
- **Registrado em 23/11/2026:** como no orçamento solar (SOL-XXXXXX, feito em 23/11, migration 0056), trocar o número sequencial
  dos pedidos (#1001…) por um código aleatório (ex.: PED-4M8T2K) no que o cliente vê: o número sequencial revela quantas
  vendas a loja faz. Mexe no pedido do cliente, no painel, nos avisos e na referência do Mercado Pago (branch própria).

## H. Depois do go-live

- Estorno automático no Mercado Pago (hoje manual).
- Newsletter e tela de inscritos.
- Avise-me quando o produto inteiro é reativado.
- Contas Mercado Pago separadas por loja (só com CNPJs separados).
