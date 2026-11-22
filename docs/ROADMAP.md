# Roadmap — o que falta para uma loja profissional

> Lista viva de tudo que ainda vai ser construído, desenhado ou decidido. Criada em 21/11/2026 juntando as anotações
> do Eduardo, o "O que ainda falta" da `DOCUMENTACAO.md` e o que apareceu no código. Decisões tomadas por enquete em 21/11.
> Configuração de contas e chaves para produção fica no [`GO-LIVE.md`](GO-LIVE.md).
>
> **Situação:** 💭 a desenhar · 📐 desenhado (decidido, pronto para detalhar e construir) · 🚧 em construção · ✅ pronto

## Ordem de construção (proposta de 21/11)

1. **Base:** ensaio do banco do zero → testes automáticos (G) → LGPD, trocas e garantia (F).
2. **Loja e atendimento (A):** entrada Solar × Mobilidade, loja sugerida e confirmada, WhatsApp com o nome da loja.
3. **Custos e relatórios (C):** custo médio, valor do estoque, lucro e exportações. Vem antes do Solar porque kits e
   materiais de instalação usam custo.
4. **Energia solar (B):** orçamento com conta de luz, perguntas configuráveis, kits, materiais e PDF.
5. **Comunicação e alcance (F):** e-mails transacionais, sitemap/robots/prévias, ícone, analytics, alerta de erros.
6. **Onboarding (E).**
7. **Cursos (D).**

---

## A. Marca e estrutura do site

### A1. Binho, IntellSolar e IntellMotors 📐
- **Um site só, com duas áreas** (Solar e Mobilidade): mesma conta de cliente, mesmo carrinho e mesmo painel.
- **Binho com menos peso no atendimento:** o selo **"Escolha do Binho"** continua (forte na Mobilidade). Sai o
  **"Fale com o Binho"**: o botão flutuante e os botões de WhatsApp passam a mostrar **o nome da loja**
  ("Fale com a Intell Presidente Venceslau"), com a foto da fachada ou a logo, sem parecer que a conversa é com ele.

### A2. Alternar entre Solar e Mobilidade 📐
- **Chave no topo do site** para alternar entre as áreas (menu, cores e home mudam conforme a área).
- **Primeira visita pelo endereço principal:** tela de escolha com as duas áreas lado a lado ("Energia solar" ou
  "Mobilidade elétrica"); a escolha fica lembrada.
- A detalhar: o que é comum às duas áreas (conta, carrinho, rodapé) e o que muda (catálogo, home, banners, cores).

### A3. Loja selecionada e WhatsApp 📐
- **Sugerir e confirmar:** o site sugere uma loja e pede confirmação antes de falar no WhatsApp ou ir ao checkout.
  **Nada é enviado nem finalizado sem loja escolhida.**
- **Como sugerir, em ordem:** pelo **CEP** (pedido de forma leve) → pela **localização** do aparelho (com
  permissão) → se nenhum dos dois achar loja, mostrar a **lista das lojas** para escolher; a loja principal fica
  como sugestão padrão.
- Deixar claro em todo o site de qual loja é o estoque mostrado.

---

## B. Energia solar

### B1. Orçamento de energia solar pelo site 📐
- **Painel + WhatsApp:** o pedido fica salvo no painel com status (novo, em análise, enviado, fechado) e a foto da
  conta de luz; o WhatsApp da loja abre com o resumo e o **link da foto** (o link do WhatsApp não leva arquivo).
- **Campos:** nome, WhatsApp, cidade, foto da conta de luz, consumo e valor da conta, endereço da instalação, tipo de
  imóvel e telhado, **objetivo** (ex.: instalar ar-condicionado, aumentar o número de aparelhos, já tem
  ar-condicionado hoje?).
- **Perguntas configuráveis pelo painel, por tipo de cliente:** para todos, só rural, só comércio, só residência…
- A detalhar: tipos de resposta (escolha, texto, número, sim/não), loja que recebe (a selecionada, A3).

### B2. Kits de energia solar 📐
- **Só orçamento:** o kit aparece com fotos, ficha técnica e "a partir de R$"; o botão abre o orçamento (B1).
- **Kit = conjunto de itens do estoque** (painéis, inversor, estrutura…). Vender/instalar um kit **baixa cada peça**
  do estoque; a disponibilidade do kit = quantos dá para montar com as peças da loja.

### B3. Materiais de instalação (não vendidos no site) 📐
- Cadastro de materiais com estoque e custo, que **não aparecem no site**.
- **Orçamento final montado no painel:** kit + materiais + mão de obra + margem → **gera PDF** com a marca para
  mandar no WhatsApp.
- A detalhar: a instalação fechada baixa os materiais do estoque; modelo do PDF.

---

## C. Gestão e números

### C1. Custo de compra, valor do estoque e lucro 📐
- **Padrão de mercado: custo médio ponderado, por loja** (aceito pelo fisco; UEPS é proibido no Brasil; PEPS fica de fora
  por ser mais trabalhoso).
- **Custo da unidade** = preço pago − descontos + frete + seguro + impostos **não recuperáveis** + outras despesas de
  aquisição (ex.: taxa de importação, montagem antes de vender). Campos na **entrada de estoque**, com **data da
  compra opcional**.
- **Transferência entre lojas leva o custo junto.**
- Telas: valor do estoque hoje (por loja e total), lucro e margem por venda, produto, categoria e loja.
- Confirmar com o contador: regime tributário (no Simples, em geral o ICMS da compra entra no custo).

### C2. Exportar relatórios 📐
- **Tudo que for relatório pode ser exportado**, em **mais de um formato** (planilha Excel/CSV e PDF):
  vendas, lucro e margem, estoque e valor, movimentações (e os que surgirem).
- Filtros: período e loja (respeitando as lojas de cada pessoa).
- **Nova permissão no cargo: "Exportar relatórios"** (em Equipe e cargos).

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
| Política de privacidade e termos de uso (LGPD), aceite no cadastro | 💭 texto com o jurídico |
| Página de trocas, devoluções e garantia (7 dias de arrependimento em compra online) | 💭 |
| E-mails transacionais (pedido, pagamento, entrega, liberação, avise-me sem conta) | 💭 dá para desenvolver antes do domínio |
| `sitemap.xml`, `robots.txt`, prévia ao compartilhar (WhatsApp/Instagram) | 💭 |
| Ícone da aba com o sol da logo | 💭 |
| Analytics (visitas, conversão, origem) e aviso de cookies | 💭 |
| Alerta de erros (checkout que falha, função que cai) | 💭 |
| Telas de detalhe e cadastro do painel no celular | 💭 |
| Push da equipe: só configuração (chaves novas) | ver `GO-LIVE.md` seção 6 |

## G. Testes automáticos 📐

- **Rodam sozinhos a cada push no GitHub**, num **banco só de testes** montado do zero com as migrations; avisam antes
  do merge se algo quebrou.
- Cobrem as regras de negócio: estoque por loja, reserva e baixa, checkout e as três situações de entrega, cupons,
  permissões por cargo e por loja, transferência, liberação, avise-me.
- Base: os regressivos manuais de 28/10 e 21/11 registrados no `MULTILOJA.md`.

## H. Depois do go-live

- Estorno automático no Mercado Pago (hoje manual).
- Newsletter e tela de inscritos.
- Avise-me quando o produto inteiro é reativado.
- Nota fiscal (sem decisão).
- Contas Mercado Pago separadas por loja (só com CNPJs separados).
