# Roadmap — o que falta para uma loja profissional

> Lista viva de tudo que ainda vai ser construído, desenhado ou decidido. Criada em 21/11/2026 juntando as anotações
> do Eduardo, o "O que ainda falta" da `DOCUMENTACAO.md` e o que apareceu no código.
> Configuração de contas e chaves para produção fica no [`GO-LIVE.md`](GO-LIVE.md).
>
> **Situação:** 💭 a desenhar (tem perguntas abertas) · 📐 desenhado (pronto para construir) · 🚧 em construção · ✅ pronto
>
> Cada item é desenhado **antes** de virar código: as perguntas abertas são respondidas e anotadas aqui.

---

## A. Marca e estrutura do site

### A1. Binho, IntellSolar e IntellMotors 💭
Como as marcas convivem no site: hoje o site é "Intell Solar & Motors" com foco em mobilidade elétrica e o Binho
como personagem/atendimento.
- Perguntas: um site só com duas áreas, ou dois sites? Mesma conta de cliente e mesmo carrinho para as duas? Mesmo
  WhatsApp ou números diferentes por área? Qual o papel do Binho (marca, rosto, atendimento)?

### A2. Alternar entre Solar e Mobilidade 💭
"Sistema de troca entre placa solar e autopropelido / mobilidade urbana."
- Perguntas: é uma chave no topo para alternar entre as duas áreas (cores, menu e home mudam)? Ou é **troca** no
  sentido comercial (dar um equipamento como parte do pagamento de outro)?

### A3. Loja selecionada e WhatsApp mais simples 💭
Sempre falar com a loja certa (a escolhida no topo). Nunca enviar mensagem nem finalizar pedido sem loja escolhida.
Deixar claro para o cliente de qual loja é o estoque que ele está vendo, sem confundir.
- Hoje (multiloja 4b): o site sempre tem uma loja (cookie → loja da conta → principal) e o cliente pode nem perceber
  que escolheu.
- Perguntas: na primeira visita, perguntar a loja (janela) ou sugerir e deixar trocar? O que fazer quando o cliente
  quer algo que só outra loja tem?

---

## B. Energia solar

### B1. Orçamento de energia solar pelo site 💭
O cliente preenche um formulário (consumo, cidade, tipo de telhado…) e **anexa a foto da conta de luz**; ao enviar,
abre o WhatsApp da loja com tudo pronto.
- Ponto técnico: o link do WhatsApp **não leva arquivo**. A foto precisa ser enviada para o nosso armazenamento e a
  mensagem leva um link para ela (ou o pedido também fica salvo no painel).
- Perguntas: quais campos o formulário pede? O orçamento fica registrado no painel (com status: novo, em análise,
  enviado, fechado)? Vai para qual loja/WhatsApp?

### B2. Kits de energia solar à venda 💭
Cadastrar kits (painéis, inversor, estrutura) como produtos vendáveis no site.
- Perguntas: vendido direto no site com pagamento, ou só "pedir orçamento"? O kit é um produto único ou um conjunto
  de itens do estoque (baixa cada peça)? Instalação inclusa?

### B3. Materiais de instalação (não vendidos no site) 💭
Cadastro de materiais usados na instalação (cabos, conectores, estrutura…), com estoque e custo, que **não aparecem
no site** mas entram no orçamento final da instalação.
- Perguntas: o orçamento de instalação é montado no painel (itens + mão de obra) e gera um PDF/mensagem? A instalação
  baixa esses materiais do estoque?

---

## C. Gestão e números

### C1. Custo de compra, valor do estoque e lucro 💭
Na entrada de estoque, informar o **valor de compra** (separado do preço de venda) e, opcionalmente, a **data de
aquisição**. Ver valor total do estoque hoje, lucro das vendas e margens.
- Perguntas: o custo é por entrada (cada lote com seu preço) ou um custo atual por produto? Como calcular o custo da
  venda quando há lotes com preços diferentes (custo médio é o mais simples)? Frete e impostos da compra entram no custo?

### C2. Exportar relatórios de vendas por cargo 💭
Exportar relatórios (vendas, produtos, estoque, lucro) em planilha, liberado só para cargos escolhidos.
- Hoje já existe exportação de clientes. Perguntas: quais relatórios? Período e loja como filtro? Quais cargos?

---

## D. Conteúdo: cursos 💭

Área pública de **cursos** (ex.: trânsito e segurança para quem roda de autopropelido, que não exige habilitação),
com cadastro de cursos e aulas pelo painel, anúncios da loja personalizáveis no fim de cada aula/curso e uma pergunta
de perfil (já tem veículo? idade, sexo…) para oferecer produtos certos.
- Perguntas: vídeo (YouTube/Vimeo ou upload), texto ou os dois? Precisa de login para assistir? Certificado? Prova?
- Cuidado com a LGPD: perfil para oferecer produtos exige **consentimento claro** e finalidade explicada; perguntar só
  o que for usar.

---

## E. Onboarding 💭

- **Primeiro uso da loja (superadmin):** assistente que guia a configuração inicial (dados da loja, Pix e parcelas,
  áreas de entrega, primeiro produto, equipe). Casa com o go-live num banco novo.
- **Equipe nova:** apresentação do painel conforme o cargo (o que cada tela faz).
- **Visitante do site:** boas-vindas na primeira visita (escolher a loja — ver A3 —, como comprar, test drive).
- Perguntas: o assistente da loja pode ser pulado e retomado? Para visitantes, uma janela só ou dicas pela página?

---

## F. Antes do go-live (fundação)

| Item | Situação |
|---|---|
| Ensaio do banco do zero (todas as migrations num projeto vazio) | 💭 ver `GO-LIVE.md` seção 1 |
| Política de privacidade e termos de uso (LGPD), aceite no cadastro | 💭 texto com o jurídico |
| Página de trocas, devoluções e garantia (7 dias de arrependimento em compra online) | 💭 |
| E-mails transacionais (pedido, pagamento, entrega, liberação, avise-me sem conta) | 💭 dá para desenvolver antes do domínio |
| `sitemap.xml`, `robots.txt`, prévia ao compartilhar (WhatsApp/Instagram) | 💭 |
| Ícone da aba com o sol da logo | 💭 |
| Analytics (visitas, conversão, origem) e aviso de cookies | 💭 |
| Alerta de erros (checkout que falha, função que cai) | 💭 |
| Telas de detalhe e cadastro do painel no celular | 💭 |
| Push da equipe: só configuração (chaves novas) | ver `GO-LIVE.md` seção 6 |

## G. Qualidade: testes automatizados 💭

Testes que cobrem as regras de negócio (estoque por loja, reserva e baixa, checkout e as três situações de entrega,
cupons, permissões por cargo e por loja, transferência…) e rodam sempre que algo muda, para achar bugs antes do cliente.
- Hoje: regressivos manuais com Playwright (28/10 e 21/11) registrados no `MULTILOJA.md`.
- Perguntas: rodar a cada push no GitHub (automático) ou sob demanda? Contra o banco de desenvolvimento ou um banco
  só de testes (mais seguro, recomendado)?

## H. Depois do go-live

- Estorno automático no Mercado Pago (hoje manual).
- Loja sugerida pela localização.
- Newsletter e tela de inscritos.
- Avise-me quando o produto inteiro é reativado.
- Nota fiscal (sem decisão).
- Contas Mercado Pago separadas por loja (só com CNPJs separados).
