# Intell Motors — Documentação do sistema

> Escrita para quem **não é programador**: dono da loja, operadores do painel e quem for cuidar do projeto.
> Termos técnicos aparecem só quando necessário, sempre explicados.
>
> **Regra deste documento:** a cada funcionalidade nova ou mudança, esta página é atualizada
> e a mudança é anotada no [Histórico](#12-histórico-de-mudanças) no fim.

Última atualização: **17/12/2026**

---

## Sumário

1. [O que é o sistema](#1-o-que-é-o-sistema)
2. [As peças e como elas conversam](#2-as-peças-e-como-elas-conversam)
3. [A loja (o que o cliente vê)](#3-a-loja-o-que-o-cliente-vê)
4. [O painel (o que a equipe usa)](#4-o-painel-o-que-a-equipe-usa)
5. [Regras de estoque](#5-regras-de-estoque)
6. [Pagamentos](#6-pagamentos)
7. [Entrega, CEP e liberação de venda](#7-entrega-cep-e-liberação-de-venda)
8. [Equipe, cargos e convites](#8-equipe-cargos-e-convites)
9. [Rotinas automáticas](#9-rotinas-automáticas)
10. [Segurança e privacidade](#10-segurança-e-privacidade)
11. [O que ainda falta](#11-o-que-ainda-falta)
12. [Histórico de mudanças](#12-histórico-de-mudanças)
13. [Anexo técnico: configurar e publicar](#13-anexo-técnico-configurar-e-publicar)
14. [Checklist de entrega (go-live e domínio próprio)](#14-checklist-de-entrega-go-live-e-domínio-próprio)

---

## 1. O que é o sistema

Um site de vendas (e-commerce) da Intell Motors, de Presidente Venceslau/SP, que vende patinetes,
triciclos de drift, motos e bikes elétricas, acessórios e peças. Junto com a loja existe um **painel
administrativo** (chamado no projeto de CMS) onde a equipe cadastra produtos, acompanha pedidos e
atende clientes.

**Marca.** O site usa uma logo única, **Intell Solar & Motors** (sol laranja + "INTELL" azul). A
venda de energia solar vai entrar no mesmo site no futuro. A logo fica num lugar só do código
(`src/components/brand.tsx`), então trocar a imagem muda o site inteiro de uma vez.

**Cores.** As duas cores vêm da logo, cada uma com um papel:

| Cor | Onde aparece |
|---|---|
| **Laranja** do sol (#FC7A00) | Ação de compra na loja: Comprar, Adicionar à sacola, ofertas, contador da sacola. |
| **Azul** do "INTELL" (#00A6F8) | Informação e navegação: faixa de aviso no topo da loja, sininho, ícones de garantia no produto, links de ajuda. E **todo o painel**: menu, botões principais, destaques, foco dos campos. |

As cores ficam definidas num só lugar (`src/app/globals.css`). No painel, tudo o que era laranja vira
azul automaticamente.

Três ideias guiam tudo:

- **A loja só entrega onde atende.** Não há transportadora. Se o CEP do cliente está fora da área,
  ele não consegue pagar sozinho: é encaminhado ao WhatsApp e a loja pode liberar a venda.
- **O WhatsApp continua sendo o canal principal.** O site não substitui a conversa; ele organiza
  pedido, estoque e pagamento, e cria atalhos para o WhatsApp em todo lugar.
- **O estoque é sempre o real.** Cada entrada e saída fica registrada, e o site nunca vende o que
  não tem.

---

## 2. As peças e como elas conversam

| Peça | O que é, em palavras simples |
|---|---|
| **Site (Next.js)** | O programa que monta as páginas da loja e do painel. Fica hospedado na **Vercel**. |
| **Supabase** | O "cofre" do sistema: guarda os dados (banco de dados), as contas e senhas (login), e as fotos e vídeos (armazenamento). |
| **Banco de dados** | Uma grande planilha organizada em tabelas: produtos, pedidos, clientes, cupons… |
| **Migrations** | Arquivos numerados (0001, 0002…) que descrevem, passo a passo, como o banco deve ser montado. Rodar todos em ordem recria o banco igual em qualquer lugar. Ficam em `supabase/migrations`. |
| **Edge Functions** | Pequenos programas que rodam dentro do Supabase, longe do navegador. Usados para tudo que envolve segredo, como falar com o Mercado Pago. Ficam em `supabase/functions`. |
| **Mercado Pago** | Quem processa Pix e cartão. A loja nunca vê o número do cartão do cliente. |
| **Rotinas agendadas (pg_cron)** | Um "despertador" dentro do banco que executa tarefas sozinho de tempos em tempos (ex.: devolver estoque de pedido não pago). |

---

## 3. A loja (o que o cliente vê)

**Home.** Banners (com versão própria para celular), vitrines de produtos em destaque, a vitrine
"O Binho recomenda" (produtos com o selo **Escolha do Binho**, com uma frase do dono) e, se ligada,
uma **janela de abertura** no formato de story, com foto ou vídeo e botão.

**Catálogo.** Lista de produtos com busca, filtros por categoria e ofertas.

**Página do produto.** Galeria de fotos, vídeo vertical opcional, variações (ex.: cor), preço,
preço no Pix, parcelamento, disponibilidade real e botões para comprar ou pedir pelo WhatsApp.
Se uma variação está esgotada, aparece **Avise-me**. Quando a variação volta a ter estoque, o
cliente recebe o aviso no **sininho** do site, com um link que abre o produto já na opção certa.
O aviso chega para quem pediu logado ou para quem tem conta com o mesmo e-mail que deixou. Cada
pedido de aviso é atendido uma vez só. Quem não tem conta fica guardado para quando o envio por
e-mail existir.

**Sacola (carrinho).** Guarda os itens mesmo sem login (no aparelho) e junta com a conta quando a
pessoa entra. Não deixa colocar mais do que existe em estoque.

**Conta.** Cadastro com e-mail e senha (pedindo nome, CPF, nascimento e telefone) ou com o Google.
Recuperação de senha por e-mail. Em "Minha conta" o cliente vê pedidos e dados.

**Checkout (finalizar compra).** Confere o CEP, calcula entrega, cupom e desconto do Pix, e mostra
o total **calculado pelo servidor** (o navegador não consegue alterar preço). O cliente escolhe:
Pix, cartão (com parcelas) ou **Combinar com o vendedor**. Pode escolher retirada na loja.

**Pedido.** Página com status em tempo real e o QR code do Pix, quando for o caso.

**Suporte.** O cliente abre um chamado (dúvida, manutenção, garantia), conversa com a equipe dentro
do chamado e pode mandar fotos. A loja tem 24 h como prazo de resposta (visível no painel).

**Sininho de notificações.** Avisa o cliente na hora quando o pedido muda de status, quando a
equipe responde um chamado ou quando um produto do Avise-me volta ao estoque.

**WhatsApp em todo lugar.** Botão flutuante em todas as páginas; mensagens já vêm escritas com o
produto, o carrinho ou o CEP.

**Menu no celular.** O botão ☰ no topo abre um menu em tela cheia (no estilo do site da Apple): as
categorias em letras grandes, Ofertas e Todos os produtos, e embaixo conta, sacola, suporte e WhatsApp.
Para quem é da equipe aparece também o botão **Painel da loja**.

---

## 4. O painel (o que a equipe usa)

Endereço: `/admin`. Só aparece para quem está na equipe. Cada pessoa só vê os menus que o cargo
dela permite.

| Menu | Para que serve |
|---|---|
| **Painel** | Números de vendas do período (hoje, 7 dias, 30 dias, 12 meses), gráficos e pendências. |
| **Pedidos** | Lista e detalhe de cada pedido: avançar status (separação → entrega/retirada → entregue), confirmar pagamento "combinar com o vendedor", cancelar, mandar mensagem pronta no WhatsApp, **verificar o pagamento no Mercado Pago**. Também registra **pedido manual** (venda feita no balcão ou WhatsApp), que já baixa o estoque. |
| **Liberação de vendas** | Fila de clientes fora da área que pediram entrega. "Liberar" gera um link único com o frete combinado; "Recusar" fecha a solicitação. |
| **Cupons** | Cupom de % ou valor fixo, com validade, limite de usos, limite por cliente, valor mínimo e alcance (loja toda, categoria, produto/variação ou produtos "Escolha do Binho"). |
| **Clientes** | Lista com busca e filtros, detalhe de cada cliente (pedidos, chamados, avise-me) e exportação em planilha (CSV), só para quem tem a permissão "Baixar a planilha de clientes". |
| **Produtos** | Cadastro completo: fotos (com otimização automática de tamanho), vídeo, variações, preço e promoção, regras de Pix/parcelas próprias, frete grátis ou acréscimo de frete, selo Escolha do Binho. Na lista, a etiqueta dourada ⭐ mostra quem tem o selo, e o filtro **Vitrine** separa: só destaques, só Escolha do Binho, os dois, ou nenhum. **Preço e estoque podem ficar para depois:** sem preço, o produto é salvo **fora do site** ("Preço a definir") e só vai para o site quando tiver preço. O filtro **Pendentes** mostra o que falta em cada um (preço, foto, estoque nunca lançado, custo). A tela **Revisar preços e estoque** junta tudo numa tabela: preço, quantidade contada e custo da loja escolhida, e "Ativo", salvando de uma vez. |
| **Categorias** | Nome, ícone, descrição e ordem. |
| **Estoque** | Saldo por variação, histórico de entradas e saídas e ajustes manuais. |
| **Home e destaques** | Banners, produtos em destaque e a janela de abertura (story). Cada área cuida da sua home: em Mobilidade, os banners e destaques da home de mobilidade e a janela; em Solar (**Home solar: banners e kits**), só os banners e os **kits em destaque** da home solar; em Geral, tudo, com uma etiqueta dizendo em qual home cada destaque aparece. |
| **Áreas atendidas** | CEPs ou faixas de CEP atendidos, valor da entrega e frete grátis acima de um valor. |
| **Suporte** | Chamados com conversa, fotos, anotação interna e prazo de 24 h. |
| **Equipe e cargos** | Quem acessa o painel, com qual cargo, e convites por link. Veja a [seção 8](#8-equipe-cargos-e-convites). |
| **Energia solar (orçamentos)** | Cada pedido de orçamento: kit, **materiais do orçamento** (peças e materiais do estoque, que não aparecem no site), **valor sugerido** (kit + materiais; a mão de obra entra ao digitar o valor da Proposta) e, para quem tem "Custo e margem", o **custo estimado do material** e a **margem** da proposta (ou do valor fechado). **📄 Proposta (PDF)** com a marca, para imprimir ou mandar no WhatsApp. Fechado **reserva** kit + materiais; o quadro 🛒 mostra o que comprar; a instalação concluída na Agenda **dá baixa** no estoque e mostra o custo real e a margem. |
| **Relatórios** | Números do período escolhido (este mês, mês anterior, 30/90 dias, este ano ou datas), da loja do seletor e da área. Vendas, lucro e margem, solar (vendido, kWp, conversão). **Números de gestão** (17/12): cupons usados; valor do estoque pelo custo, estoque parado (com saldo e sem venda há mais de 60 dias) e movimentações de estoque do período; tempo até o 1º atendimento dos pedidos solares do site, instalações concluídas e atrasadas e tempo do fechamento à instalação; chamados de suporte por tipo e tempo para resolver; vendas por pessoa da equipe (só na área Geral, para quem vê a equipe). Imprimir/salvar PDF e planilha só para quem tem a permissão "Exportar". |
| **Configurações** | Desconto do Pix, parcelas, parcela mínima, tempo de reserva, prazos, dados do dono (selo Escolha do Binho). Botão **🧭 Menu do painel** (só o Superadmin): esconde do painel, para toda a equipe, o que a loja não usa (liga/desliga cada item de Solar, Mobilidade e Geral); a tela desligada mostra "Módulo desligado" a quem abrir pelo endereço; nada é apagado e o site não muda. Botão **💳 Pagamentos** (só o Superadmin altera): escolhe a empresa de pagamento (gateway; hoje Mercado Pago, Asaas "em breve"), liga e desliga **Pix online** e **cartão online**, e mostra se a conexão e as chaves estão ok. "Combinar com o vendedor" fica sempre ligado. |

O menu mostra contadores vermelhos para o que precisa de atenção: liberações pendentes, pedidos
"combinar com o vendedor" aguardando e chamados abertos.

### Painel no celular (app)

O painel funciona no celular como um aplicativo:

- **Menu embaixo, no alcance do polegar**: as 4 telas mais usadas pelo cargo da pessoa (normalmente
  Início, Pedidos, Liberações e Suporte), com os contadores vermelhos, e o botão **Mais** com o resto
  do menu, "Ver loja", "Instalar o app" e "Sair".
- **Pedidos em cartões**: no celular, cada pedido é um cartão (número, status, cliente, itens e total);
  um toque abre o pedido. No computador continua a tabela.
- **Todas as tabelas viram cartões no celular** (Produtos, Estoque, Clientes, Cupons, Categorias, Áreas):
  o item principal em cima e os outros campos como "rótulo: valor", com os botões embaixo. Botões com
  área de toque maior, filtros ocupando a largura da tela, e os botões "Editar"/"Entrada"/"Ajustar"
  levam direto ao formulário (que no celular fica abaixo da lista).
- **Painel inicial no celular**: "Precisa de ação" aparece primeiro, e os números ficam dois por linha.
- **Telas de detalhe e cadastro revisadas no celular** (17/12): todas as telas do painel foram abertas num iPhone
  simulado, sem nada saindo da tela. Fotos do produto em duas colunas, banners da home com o título inteiro, números do
  cliente lado a lado, editor de cargo e "Editar" do banner levando direto ao formulário, e botões pequenos ("Tirar",
  "Remover foto"…) e caixinhas com área de toque maior.
- **Instalar na tela inicial**: ao abrir o painel no celular, aparece o convite **"Instale o painel no
  celular"**. Depois de instalado, o painel ganha ícone próprio (o sol da logo) e abre em tela cheia,
  sem a barra do navegador.
  - **Android** (Chrome, Edge, Samsung Internet): toque em **Instalar** no convite. Se o convite não
    aparecer: menu **⋮** do navegador → **Instalar app** (ou **Adicionar à tela inicial**).
  - **iPhone**: no Safari, toque em **Compartilhar** (quadrado com seta para cima) → **Adicionar à
    Tela de Início** → **Adicionar**. O convite mostra esse passo a passo.
  - Tocou em "Agora não"? O convite some por 7 dias; dá para abrir de novo em **Mais → Instalar o
    app no celular**.
- **Segurança**: o app não guarda pedidos nem dados de clientes no aparelho; tudo vem da internet na
  hora. Sem conexão, aparece um aviso "Sem internet" com o botão "Tentar de novo". O login continua
  valendo como no navegador (sair pelo **Mais → Sair**).
- **O app fica só no painel.** Ele tem login próprio (`/admin/entrar`) e nunca mostra a loja por dentro:
  "Ver loja" e outros links da loja abrem no navegador do celular. Sair leva de volta ao login do painel.
  Quem entra com conta que não é da equipe vê o aviso "esta conta não tem acesso ao painel".

### Notificações no celular (push)

A equipe recebe avisos no celular **mesmo com o painel fechado**, e ao tocar o painel abre direto na
tela certa (o pedido, o chamado, o item do estoque).

| Aviso | Quando chega | Quem recebe |
|---|---|---|
| 💰 Pedido pago | Pix/cartão aprovado ou pagamento confirmado no painel | Quem vê **Pedidos** |
| 💬 Novo pedido para combinar | Cliente escolheu "combinar com o vendedor" | Quem vê **Pedidos** |
| ⚠️ Pagamento precisa de atenção | Pagou depois de expirar, ou valor diferente | Quem vê **Pedidos** |
| 🛠️ Novo chamado | Cliente abriu chamado no suporte | Quem vê **Suporte** |
| 💬 Cliente respondeu | Nova mensagem do cliente num chamado | Quem vê **Suporte** |
| 🚫 Esgotou / 📉 Estoque baixo | Variação ficou sem disponível ou chegou no mínimo | Quem vê **Estoque** |
| 📍 Entrega fora da área | Cliente fora da área pediu entrega | Quem vê **Liberação de vendas** |

Como ativar: **Mais → Notificações → Ativar notificações** (o Painel inicial também lembra). Na mesma tela
dá para **escolher o que receber**, **enviar um teste** e ver o **histórico** dos últimos avisos.

- **Android**: funciona no app instalado (e até no navegador).
- **iPhone**: só com o **painel instalado na tela de início** e iOS 16.4 ou mais novo (regra da Apple).
- Cada pessoa só recebe avisos das áreas que o cargo dela enxerga **e das lojas em que trabalha** (quem tem "Todas as
  lojas" recebe de todas). Na tela Notificações, o histórico segue a loja escolhida no seletor e mostra a loja de cada aviso.
- **Celular usado por mais de uma pessoa:** ao tocar em **Sair**, o aparelho para de receber os avisos de quem saiu. Quem
  entrar depois no mesmo aparelho passa a receber os próprios avisos sozinho, ao abrir o painel (não precisa reinstalar
  nem reativar).

Ações importantes (liberar venda, cancelar pedido, ajustar estoque, mudar a equipe) ficam gravadas
num **registro de auditoria**: quem fez, o quê e quando.

---

## 5. Regras de estoque

- O estoque é **por variação** (ex.: "Patinete X — preto").
- Disponível na loja = **estoque físico − reservado**.
- Quando o cliente fecha o pedido, os itens ficam **reservados** (ninguém mais compra) por um tempo
  que se ajusta em Configurações: 30 minutos para Pix e cartão; 24 horas para "combinar com o vendedor".
- **Pagou:** a reserva vira baixa definitiva.
- **Não pagou no prazo, cancelou ou o cartão foi recusado:** a reserva volta para a loja sozinha.
- Toda mudança vira uma linha no histórico de movimentações, com motivo (venda, reserva, devolução,
  ajuste, entrada, venda manual, transferência).
- **Transferência entre lojas** (com 2 ou mais lojas): Estoque → "Transferir". Sai de uma loja e entra na outra na
  hora, numa operação só; o total da rede não muda. Só sai o disponível (o que está reservado para pedido fica). Precisa
  de permissão de estoque e acesso às duas lojas.
- O banco **recusa** qualquer operação que deixaria o estoque negativo.

---

## 6. Pagamentos

**Ligar e desligar o pagamento online** (Configurações → Pagamentos, 17/12/2026). Pix e cartão online só aparecem
no site quando estão ligados. Desligados, o checkout oferece só "Combinar com o vendedor" (o pedido é reservado e a
loja chama o cliente no WhatsApp), e o site para de mostrar preço no Pix e parcelas (no produto, nos cartões, na home,
no rodapé e em "Como comprar"). Para **ligar**, o sistema testa a conexão antes: se faltar a chave secreta, o aviso
automático ou (para cartão) a chave pública, ele explica o que falta e não liga. Na loja de verdade, também não liga
com o Mercado Pago em modo de teste. Desligar é sempre aceito; pedidos já feitos com Pix ou cartão podem ser pagos
até o fim da reserva. O banco também confere: um pedido com forma desligada é recusado, mesmo que a página do cliente
estivesse aberta antes da mudança. **Instalação nova nasce com o pagamento online desligado.**

**Pix e cartão (Mercado Pago).** O pedido nasce "aguardando pagamento" e só vira "pago" quando o
Mercado Pago confirma. A tela que o cliente vê depois de pagar **não** confirma nada sozinha.

O sistema fica sabendo do pagamento por **dois caminhos**, para não depender de um só:

1. **Aviso do Mercado Pago (webhook).** Quando o pagamento cai, o Mercado Pago chama o nosso
   sistema na hora. Antes de aceitar, o sistema confere a assinatura do aviso, pergunta de novo ao
   Mercado Pago se é verdade e confere se o valor pago bate com o total.
2. **Verificação automática (reconciliação)** — *novo em 27/10/2026.* A cada 5 minutos o próprio
   sistema pergunta ao Mercado Pago como estão os pagamentos em aberto. Se algum já foi pago e o
   aviso não chegou (instabilidade, por exemplo), o pedido é confirmado mesmo assim. No histórico do
   pedido aparece: *"Pagamento confirmado pela verificação no Mercado Pago"*.

Além disso, no pedido do painel existe o botão **"Verificar agora no Mercado Pago"**, para quando o
cliente diz "já paguei" e o pedido ainda está aguardando.

Casos que o sistema **não resolve sozinho** e avisa no histórico do pedido:

- **Pagou depois de expirar:** o Pix caiu quando a reserva já tinha acabado. O estoque pode ter sido
  vendido para outra pessoa. A equipe decide: refazer o pedido ou devolver o dinheiro.
- **Valor diferente do total:** o pedido não é confirmado; alguém precisa olhar.

Confirmar um pagamento duas vezes não tem efeito: o estoque nunca é baixado em dobro.

**Combinar com o vendedor.** O pedido fica reservado por 24 h (ajustável) e a equipe confirma pelo
painel quando receber (maquininha, transferência, financiamento…).

**Pix com desconto e parcelas.** O desconto do Pix e o número de parcelas sem juros têm um padrão
da loja (Configurações) e podem ter exceção por produto. Com produtos de regras diferentes no mesmo
carrinho, vale a regra mais restritiva para parcelas, e o desconto Pix é calculado item a item.

**Estorno.** Cancelar um pedido pago pelo Mercado Pago avisa que é preciso fazer o estorno no
painel do Mercado Pago (o sistema ainda não faz o estorno sozinho).

---

## 7. Entrega, CEP e liberação de venda

- As **áreas atendidas** são cadastradas como CEP exato ou faixa (do CEP X ao CEP Y), cada uma com
  valor de entrega e, opcionalmente, frete grátis acima de um valor.
- Produto pode ter **frete grátis** (o pedido inteiro sai sem frete) ou **acréscimo de frete** por unidade.
- **Retirada na loja** é sempre grátis.
- **CEP fora da área:** em vez de pagar, o cliente vê "Consultar entrega pelo WhatsApp". O carrinho
  vira uma **solicitação de liberação** no painel.
- **Liberar:** a equipe define o frete e o sistema gera um **link único** (vale 48 h, ajustável) que
  só funciona para aquele cliente e aquele CEP, uma vez. A equipe manda o link pelo WhatsApp.

---

## 8. Equipe, cargos e convites

**Cargos.** O superadmin cria cargos (ex.: Vendedor, Estoque, Técnico) e escolhe, para cada área do
painel, se o cargo **não vê**, **só vê** ou **vê e edita**. O cargo Superadmin tem acesso total e não
pode ser editado. A loja precisa ter sempre pelo menos um superadmin ativo.

**Permissões especiais e sigilo** — *novo em 05/12/2026.* Embaixo de Pedidos e de Energia solar, caixinhas que só
valem com a área ligada: **ver a equipe toda** (sem ela, a pessoa vê só as vendas e os orçamentos dela e os do site
ainda sem dono), **trocar o vendedor** de venda manual em andamento e, para o gestor, **atribuir e trocar o vendedor
de qualquer venda** e **trocar o responsável de qualquer orçamento**.

**Exportar** — *novo em 17/12/2026.* Mais três caixinhas: **Exportar os relatórios de vendas** (Pedidos),
**Exportar os relatórios de energia solar** (Energia solar) e **Baixar a planilha de clientes** (Clientes). Sem elas, a
pessoa vê os relatórios e a lista de clientes na tela, mas não aparecem os botões de imprimir/salvar PDF nem de baixar a
planilha (e o endereço da planilha de clientes recusa). Os cargos que já existiam vieram com elas marcadas, para nada
mudar de surpresa: vale desmarcar "Baixar a planilha de clientes" de quem não precisa (a planilha leva CPF e contatos).

**Adicionar pessoa** — *atualizado em 27/10/2026.* Em Equipe e cargos, informe e-mail, nome e cargo.

- **Se a pessoa já tem conta** na loja (e-mail ou Google): entra na equipe na hora.
- **Se ainda não tem:** o painel cria um **convite com link único** e mostra os botões
  "Mandar no WhatsApp" e "Copiar link". A pessoa abre o link e:
  - cria a senha ali mesmo (o e-mail já vem preenchido) e cai direto no painel; **ou**
  - entra com o Google, usando a conta do mesmo e-mail do convite.

Regras do convite:

- Vale **7 dias** e funciona **uma vez só**.
- Só aceita a pessoa com **o mesmo e-mail** do convite. Se alguém abrir o link logado em outra
  conta, o site avisa e oferece sair.
- Em "Convites pendentes" a equipe pode **gerar link novo** (o antigo para de funcionar e ganha
  mais 7 dias) ou **cancelar** o convite.
- Só superadmin convida alguém como superadmin.
- Não depende de e-mail: funciona mesmo antes de a loja ter domínio próprio.

> Cuidado: o link é a "chave" do convite. Mande só para a pessoa certa. Se mandou errado,
> cancele o convite.

---

## 9. Rotinas automáticas

| Rotina | Frequência | O que faz |
|---|---|---|
| Expirar pedidos | a cada 5 min | Pedido não pago no prazo vira "expirado" e a reserva volta ao estoque. Links de liberação vencidos também expiram. |
| Verificar pagamentos no Mercado Pago | a cada 5 min | Pergunta ao Mercado Pago sobre os pagamentos em aberto dos últimos 3 dias e confirma os que já foram pagos. Só roda quando existe pagamento em aberto. *(novo em 27/10/2026)* |
| Notificações do cliente | na hora | Pedido mudou de status, equipe respondeu chamado ou produto do Avise-me voltou ao estoque → aviso no sininho. |

---

## 10. Segurança e privacidade

- **Cada cliente só vê os próprios dados.** Isso é garantido pelo próprio banco (regras chamadas
  RLS), não só pelas telas.
- **A equipe só vê o que o cargo permite**, também conferido pelo banco.
- **Preço e desconto são sempre recalculados no servidor.** Mudar o valor no navegador não adianta.
- **Segredos** (chave do Mercado Pago, chave mestra do Supabase) ficam só no servidor e nunca vão
  para o navegador.
- **Quem fez e quando.** Cada cadastro guarda quem criou e quem alterou por último, com data e hora; produtos,
  preços, cupons, configurações, áreas, lojas e equipe guardam o histórico completo das mudanças. O banco preenche
  sozinho e só aceita o autor informado pelo servidor do site (detalhes em `docs/AUDITORIA.md`).
- **Números de pedido e de chamado são sorteados** (6 dígitos), para não revelar quantas vendas a
  loja faz nem permitir adivinhar o pedido de outra pessoa.
- **CPF e nascimento** são pedidos porque o Mercado Pago exige do pagador. RG não é coletado (LGPD).
- **Proteção contra robôs.** Login (loja e painel), criar conta, "esqueci a senha" e aceite de convite mostram a
  caixinha "Não sou um robô" da Cloudflare (Turnstile). Quase sempre ela se confirma sozinha em 1 ou 2 segundos; às
  vezes pede um clique. Isso impede que programas fiquem testando senhas ou criando contas falsas. Só aparece quando a
  chave está configurada (no site de produção); em desenvolvimento fica desligada.

---

## 11. O que ainda falta

> Planos e ideias novas (energia solar, cursos, custos e lucro, onboarding, testes automatizados…) estão em
> [`docs/ROADMAP.md`](ROADMAP.md), com as perguntas de cada um.

> **Plano até a virada (17/12/2026):** cadastro com preço e estoque a definir, área de pagamentos (gateway) em
> Configurações, banners da home solar, avise-me do produto reativado, gerenciador de menu, permissão de exportar
> relatórios, números de gestão, telas do painel no celular, conferência do B3 e uma varredura completa com testes de
> tela. Detalhes e decisões no topo do [`ROADMAP.md`](ROADMAP.md).
>
> ✅ **Resolvido em 17/12:** o pagamento online agora liga e desliga em Configurações → Pagamentos. A loja pode entrar no
> ar só com "Combinar com o vendedor" enquanto a conta do Mercado Pago está em análise.

Comparado ao PRD (documento de requisitos):

| Item | Situação |
|---|---|
| E-mails automáticos (confirmação de pedido, link de liberação, avise-me) | **Aguardando domínio próprio.** Sem domínio, os serviços de e-mail não entregam para clientes. Hoje os links seguem pelo WhatsApp. |
| Avise-me por e-mail | Quem tem conta já recebe pelo sininho. Quem deixou só o e-mail (sem conta) fica guardado esperando o envio por e-mail. |
| Pagamento online desligável (só "Combinar com o vendedor") | **Pronto** (17/12): Configurações → Pagamentos. Falta o segundo gateway (ex.: Asaas): a tela já tem o lugar, mas o adaptador de pagamento ainda não existe. |
| Cadastro de produto sem preço e sem estoque (para fotografar e cadastrar antes de fechar valores) | **Pronto** (17/12): preço a definir, filtro Pendentes e tela Revisar preços e estoque. |
| Ligar e desligar módulos do painel (gerenciador de menu) | **Pronto** (17/12, 0082): Configurações → Menu do painel. |
| Avise-me quando o **produto inteiro** é reativado | **Pronto** (17/12, 0081): reativar o produto avisa na hora quem espera nas lojas que têm saldo. |
| Números de gestão nos relatórios (1º atendimento, estoque parado, cupons, instalações, suporte, equipe) | **Pronto** (17/12, 0084). O tempo do 1º atendimento solar só conta pedidos atendidos a partir de 17/12 (antes não havia onde guardar a hora). |
| Cadastro de novidades (newsletter) e tela de inscritos com CSV | Não encontrado na loja. |
| E-mail diário com pendências para a equipe | Depende de e-mail. |
| Estorno automático no Mercado Pago | Feito manualmente no painel do Mercado Pago. |
| Pagamento criado no Mercado Pago sem registro no nosso banco | Caso raro (falha no meio da criação): a verificação automática não enxerga, porque não sabe o código da cobrança. |
| Venda de energia solar | **Pronto**: orçamento pelo site, kits com peças, materiais do orçamento com custo e margem, proposta em PDF, reserva e baixa na instalação, agenda (B3 conferido em 17/12). Faltam a calculadora "qual kit serve" e as perguntas por tipo de kit (ROADMAP B2). |
| **Multiloja** (várias lojas em cidades diferentes, estoque e contato por loja) | **Pronto** (28/10). Para abrir uma loja nova: Painel → Lojas (cadastro), estoque, áreas de entrega, equipe e "Vende pelo site". Fase 3: transferência de estoque entre lojas e página de cada loja (`/lojas`) **prontas** (21/11). Ficou para depois: loja sugerida pela localização. Detalhes em [`docs/MULTILOJA.md`](MULTILOJA.md). |
| **Quem fez e quando** (data/hora de criação e da última alteração, e quem fez: pessoa ou sistema, em tudo) | **Feito e testado no painel** (28/10). Falta conferir os casos de cliente no site, pagamento pelo Mercado Pago e pedido expirado. Detalhes em [`docs/AUDITORIA.md`](AUDITORIA.md). |
| Proteção contra robôs (Turnstile) | **Pronta no código** (16/12). Falta ligar em produção: chave na Vercel, publicar e depois ligar no Supabase (seção 14). |
| Outras telas do painel no celular | **Pronto** (17/12): todas as telas de detalhe e de cadastro revisadas uma a uma no celular. |
| Testes de tela automáticos (Playwright) | **Pronto** (17/12): site, compra, painel com três cargos e transferência, no computador e no celular, a cada push. Cenários em `docs/CENARIOS.md`. Próximos roteiros: venda manual, orçamento solar até a instalação, suporte. |
| Notificações no celular (push) para a equipe | **Feito** (ver "Notificações no celular"). Falta só a configuração de chaves no servidor (anexo técnico). |

---

## 12. Histórico de mudanças

### 17/12/2026: varredura completa (cenários e testes de tela automáticos)

- **`docs/CENARIOS.md`** (novo): o que cada área precisa fazer e como sabemos que funciona (teste de funções, de banco,
de tela ou conferência manual), com o roteiro da conferência manual por cargo.
- **Testes de tela automáticos (Playwright)**, no computador (1366 px) e no celular (390 px), a cada push no GitHub:
  - site: home, busca, página do produto, checkout sem login pede para entrar, compra com retirada e "Combinar com o
    vendedor" (o pedido fica na loja escolhida), nada passando da largura da tela;
  - painel: o Superadmin (com a verificação em duas etapas, como em produção), o Vendedor e um cargo só de Estoque
    abrem **todas as telas do próprio menu** nas três áreas, e o teste confere que cada uma abriu de fato;
    Vendedor e Estoque não veem nem abrem pelo endereço o que o cargo não permite; o pedido do site aparece para o
    vendedor da loja; Estoque → Transferir move o saldo de uma loja para a outra.
- **Achado na varredura:** no modo de produção, o Superadmin cai sempre na tela "Verificação em duas etapas" até
  ativá-la (é a regra de segurança S2, correta). A primeira versão do teste "abre todas as telas" passava sem abrir as
  telas de verdade; agora o teste entra com o código de 6 números e confere a tela de chegada.
- Cada execução cria os próprios dados no banco **só de testes** (lojas, produto, cliente e equipe com prefixo
  `teste-`) e apaga tudo no fim. No Mac: `npm run test:e2e` (porta 3100, junto com o `npm run dev`).
- Arquivos: docs/CENARIOS.md, playwright.config.ts, tests/e2e/ (global-setup, dados, totp, site.spec, painel.spec),
.github/workflows/testes.yml (job "Telas"), next.config.ts (pasta própria do servidor de testes), README.

### 17/12/2026: conferência do B3 (materiais de instalação) e margem no orçamento solar

- Conferido de ponta a ponta: peças e materiais ficam fora do site (nem busca, nem link direto, nem sitemap); o orçamento
junta kit + materiais e sugere o valor; a Proposta em PDF sai com a marca; o Fechado reserva tudo; a instalação concluída
dá baixa no kit **e nos materiais avulsos** e trava a reserva (teste novo).
- **Novo:** no quadro Materiais do orçamento, quem tem "Custo e margem" vê o **custo estimado do material** (pelo custo
médio da loja do pedido) e a **margem** sobre a Proposta, ou sobre o valor fechado quando já fechou. Item sem custo no
estoque aparece em aviso (o custo real será maior). Depois da instalação vale o custo real, em Valores da venda.
- Arquivos: lib/solar-cost.ts (novo), lib/solar-materials.ts, admin/solar/[id]/page.tsx. Testes:
tests/unit/solar-cost.test.ts e um caso novo em tests/db/kit-reserva.test.ts. Sem migration.

### 17/12/2026: telas de detalhe e cadastro no celular

- Todas as ~45 telas do painel (listas, detalhes e cadastros, nas três áreas) abertas num iPhone simulado: nenhuma sai
da tela. Corrigido o que atrapalhava o uso com o dedo:
  - **Home e destaques:** o título do banner não fica mais espremido ao lado da imagem; "Editar" rola até o formulário.
  - **Cadastro de produto:** fotos em duas colunas no celular (a etiqueta "Capa · cor" e os botões cabem), botões e
    seletor de variação maiores.
  - **Cliente:** os três números lado a lado (antes eram três cartões grandes) e os itens de cada pedido aparecem
    inteiros.
  - **Equipe e cargos:** tocar num cargo rola até o editor; o texto de cada área e as caixinhas extras não ficam mais
    uma palavra por linha; o quadro vazio "escolha um cargo" some no celular.
  - **Agenda e Perguntas do orçamento solar:** caixinhas viraram botões maiores (Equipe escalada, Para quem aparece).
  - "Tirar", "Remover foto", "Remover vídeo", "Remover arquivo", "Cancelar convite" e "Tirar da equipe" com área de
    toque maior. Textos "crie ao lado" trocados (no celular o formulário fica embaixo).
- Os campos já tinham letra de 16 px em telas de toque (o iPhone não dá zoom ao tocar).
- Sem migration. Arquivos: `src/app/admin/home/page.tsx`, `src/app/admin/produtos/[id]/page.tsx`,
`src/app/admin/clientes/[id]/page.tsx`, `src/app/admin/equipe/page.tsx`, `src/app/admin/agenda/form.tsx`,
`src/app/admin/solar/perguntas/page.tsx`, `src/app/admin/cupons/page.tsx`, `src/components/admin/ui.tsx` (Card com `id`),
botões de remover em `src/components/admin/*-input.tsx`, `attachments-block.tsx` e `src/app/admin/solar/[id]/page.tsx`.

### 17/12/2026: números de gestão nos Relatórios (migration 0084)

- Relatórios ganharam um bloco **Números de gestão**, que segue a área e a loja do seletor:
  - **Cupons usados** no período (usos, desconto dado e vendido com cupom).
  - **Estoque (Mobilidade):** valor do estoque pelo custo médio (quem tem "Custo e margem"), quantos itens estão
    **parados** (com saldo e sem venda há mais de 60 dias), a lista dos 20 mais parados e as **movimentações de estoque**
    do período por tipo (entrada, venda, ajuste, transferência…).
  - **Energia solar:** **1º atendimento** (mediana do tempo entre o pedido pelo site e a primeira mudança de status,
    mais quantos esperam agora), instalações concluídas e atrasadas e o tempo do fechamento à instalação.
  - **Atendimento e equipe (Geral):** chamados abertos, resolvidos, tempo para resolver e tabela por tipo; **vendas por
    pessoa da equipe** (pedidos com vendedor + orçamentos solares fechados), só para quem vê a equipe.
- Tudo entra na planilha e no PDF (permissão "Exportar"), sem mudar nada nas exportações.
- **Banco (0084):** coluna `solar_quotes.first_response_at` gravada por gatilho na primeira saída de "Novo" (pedidos
antigos ficam sem); consultas `stock_age` e `movement_summary`, feitas no banco para não esbarrar no limite de 1.000
linhas, liberadas só para o servidor.
- Testado no navegador (Mobilidade, Solar e Geral; computador e celular).
- Arquivos: `supabase/migrations/0084_numeros_de_gestao.sql`, `src/app/admin/relatorios/page.tsx`, `src/lib/report-stats.ts`,
`src/lib/supabase/database.types.ts`. Testes: `tests/unit/numeros-gestao.test.ts`, `tests/db/numeros-gestao.test.ts`.

### 17/12/2026: permissão "Exportar" nos cargos (migration 0083)

- Equipe e cargos ganhou três permissões especiais: **Exportar os relatórios de vendas**, **Exportar os relatórios de
energia solar** e **Baixar a planilha de clientes**. Sem elas, somem os botões de imprimir/salvar PDF e de planilha em
Relatórios (e o de planilha em Clientes), e o endereço da planilha de clientes recusa.
- Em Relatórios na área Geral (vendas e solar juntos), os botões só aparecem para quem pode exportar as duas partes.
- O botão "Imprimir tabelas" virou **"Imprimir ou salvar PDF"** (o PDF sai pela janela de impressão do navegador).
- **Banco (0083):** ação `export` em `role_permissions`. Os cargos que já viam pedidos, solar ou clientes receberam
`export` na migration (no dev: o Vendedor ficou com relatórios de vendas e planilha de clientes).
- Testado no navegador: as três caixinhas no cargo e os botões em Relatórios. O caso "sem permissão" não foi testado no
navegador (só há conta de Superadmin no dev); está garantido no código da tela e no endereço da planilha.
- Arquivos: `supabase/migrations/0083_exportar_relatorios.sql`, `src/lib/permissions.ts`, `src/app/admin/relatorios/page.tsx`,
`src/components/admin/report-tools.tsx`, `src/app/admin/clientes/page.tsx`, `src/app/admin/clientes/exportar/route.ts`.
Teste: `tests/db/exportar.test.ts`.

### 17/12/2026: gerenciador de menu do painel (migration 0082)

- **Configurações → 🧭 Menu do painel** (só o Superadmin): os itens do menu de Solar, Mobilidade e Geral com
liga/desliga. Desligado some do menu (computador e celular) de toda a equipe; desligar todos de uma área tira a área da
chave Solar | Mobilidade | Geral. Quem abre a tela pelo endereço ou por um aviso vê **"Módulo desligado"** (o
Superadmin tem o botão para religar). Nada é apagado e o site não muda.
- Sempre ligados (para ninguém se trancar): Painel, Notificações, Configurações, Equipe e cargos, Duas etapas e Ver o
tour. Tela que aparece em mais de uma área (ex.: Relatórios) só fecha com todas desligadas; "Kits" desligado em Solar
não fecha "Produtos" em Mobilidade.
- Diferente do cargo: o cargo diz **quem** vê cada tela; o menu diz **o que a loja usa**.
- **Banco (0082):** coluna `hidden_menu` em `store_settings` (chaves "área:endereço"). A lista do menu saiu do layout
para `src/lib/admin-nav.ts`, usada pelo menu e pelo gerenciador.
- Testado no navegador (computador e celular): desligar Cupons e Liberação de vendas (somem do menu; /admin/cupons
mostra o aviso), desligar todo o Solar (a chave Solar some), religar tudo pela tela.
- Arquivos: `supabase/migrations/0082_menu_do_painel.sql`, `src/lib/admin-nav.ts`, `src/app/admin/layout.tsx`,
`src/app/admin/config/menu/`, `src/app/admin/config/page.tsx`. Teste: `tests/unit/menu-do-painel.test.ts`.

### 17/12/2026: avise-me quando o produto inteiro volta (migration 0081)

- Antes, o avise-me só saía quando o estoque de uma loja voltava ou quando uma **variação** era reativada. Se o
**produto todo** estava fora do site e a loja o reativava, ninguém era avisado até a próxima mudança de estoque.
- Agora, ao reativar o produto, quem pediu o aviso recebe "Voltou ao estoque!" no sininho, em cada loja que tem saldo
daquela variação. Loja sem saldo continua esperando; variação desativada não avisa; desativar e reativar de novo não
repete o aviso. Se o aviso falhar, a reativação do produto acontece mesmo assim.
- Sem mudança de tela (o efeito é a notificação do cliente); conferido pelo teste de banco.
- Arquivos: `supabase/migrations/0081_avise_me_produto_reativado.sql`. Teste: `tests/db/avise-me.test.ts`.

### 17/12/2026: cada área cuida da sua home (banners e destaques)

- **Painel → Solar → Home solar: banners e kits** (antes "Banners da home solar"): os destaques agora são só os
**kits em destaque** da home solar, e a lista para adicionar mostra só kits. Em Mobilidade, só os produtos dela. Em
Geral, todos, com a etiqueta "☀️ Home solar" ou "🛵 Home mobilidade". As setas ↑↓ trocam só com o vizinho da mesma
tela (como nos banners), então mexer na ordem dos kits não bagunça a de mobilidade.
- A lista para adicionar destaque não oferece mais peças e materiais (categorias fora do site), que nunca apareciam
na vitrine.
- No celular, o nome do destaque quebra linha em vez de virar "Kit …", e o seletor ocupa a largura toda.
- Testado no navegador nas três áreas, com troca de ordem dos kits conferida na home solar (e desfeita).
- Arquivos: `src/app/admin/home/page.tsx`, `src/app/admin/home/actions.ts`, `src/app/admin/layout.tsx`.

### 17/12/2026: área de pagamentos (migration 0080)

- **Configurações → Pagamentos** (só o Superadmin altera; os outros cargos com acesso a Configurações só veem): escolha do gateway (Mercado Pago; Asaas aparece como "em breve"), Pix online e
cartão online ligam e desligam, quadro de conexão com a conta e as chaves (só "tem / não tem", nunca o valor).
- Para ligar, testa a conexão (nova Edge Function `pagamento-status`); com chave faltando ou recusada, explica e não
liga. Na produção da Vercel, também recusa o modo de teste do Mercado Pago.
- **Banco (0080):** colunas `payment_gateway`, `online_pix_enabled`, `online_card_enabled` em `store_settings`
(começam desligadas), função `payment_method_enabled` e gatilho em `orders` que recusa pedido do site com forma
desligada (`payment_unavailable`). Venda manual não é afetada.
- **Site:** o checkout mostra só as formas ligadas (sem nenhuma, explica que o pagamento é combinado com a loja e o
botão vira "Reservar pedido"). Preço no Pix e parcelas somem quando a forma está desligada: página do produto,
cartões, home, rodapé e "Como comprar". O aviso de CPF deixou de citar o Mercado Pago.
- No banco de desenvolvimento, Pix e cartão ficaram **ligados** (Mercado Pago de teste), como antes.
- Testado no navegador (computador e celular): ligar pela tela (passou no teste de conexão), checkout com as três
formas, checkout só com o vendedor, e a corrida "cliente com Pix escolhido e a loja desliga" (recusado, sem pedido).
- Arquivos: `supabase/migrations/0080_formas_de_pagamento.sql`, `supabase/functions/pagamento-status/`,
`src/app/admin/config/pagamentos/`, `src/lib/payment-gateway.ts`, `src/lib/payment-status.ts`, `src/lib/payment.ts`,
`src/lib/settings.ts`, `src/lib/orders.ts`, `src/components/store/checkout-form.tsx`, `product-card.tsx`, `footer.tsx`,
`signup-form.tsx`, `src/app/(loja)/checkout/page.tsx`, `page.tsx`, `produto/[slug]/page.tsx`, `como-comprar/page.tsx`,
`src/app/admin/config/page.tsx`. Testes: `tests/db/formas-de-pagamento.test.ts`, `tests/db/setup.ts` (liga o pagamento
online antes dos testes de banco), `tests/unit/formas-de-pagamento.test.ts`.

### 17/12/2026: cadastro com preço e estoque a definir (migrations 0078 e 0079)

- **Preço opcional no cadastro.** Em branco = "Preço a definir": o produto é salvo **fora do site** e não entra na venda
manual. Para ativar, precisa de preço em todas as variações ativas; o banco garante isso (0078), então um produto sem
preço nunca chega ao checkout. Kits "só orçamento" e peças fora do site podem ficar sem preço; no site, o kit sem preço
mostra **"Sob consulta"** (cartão, página do kit e prévia ao compartilhar sem valor).
- Variação nova sem preço num produto que já está no site entra **desativada**, com aviso.
- **Lista de produtos:** filtro **Pendentes** e etiqueta "Falta: preço, foto, estoque, custo" (custo só para quem vê
custo; "estoque" = nunca lançado, diferente de esgotado; kits só orçamento só cobram a foto). Preço zerado aparece como
"Preço a definir".
- **Nova tela Produtos → Revisar preços e estoque:** uma linha por variação com preço, quantidade contada e custo da loja
escolhida, e "Ativo". Salva só o que foi mudado (uma venda feita com a tela aberta não é desfeita); a primeira
quantidade numa loja entra como **estoque inicial** com o custo junto; depois, como ajuste por contagem. Cada coluna
segue a permissão do cargo (produtos, estoque, custo). Uma linha com problema não impede as outras.
- **Venda manual:** item com preço zerado é recusado (o vendedor digita o valor combinado).
- No celular, os filtros de categoria (lista e revisão) ocupam a linha toda, para o nome não ficar cortado.
- Testado no navegador (computador e celular): cadastro sem preço, Pendentes, revisão com estoque inicial + custo,
recontagem (ajuste −1) e recusa de apagar o preço de produto no site sem perder o resto do que foi salvo.
- Arquivos: `supabase/migrations/0078_preco_a_definir.sql`, `0079_pendencias_cadastro.sql`, `src/lib/pending.ts`,
`src/lib/pending-server.ts`, `src/app/admin/produtos/actions.ts`, `page.tsx`, `[id]/page.tsx`, `revisar/`,
`src/components/admin/product-fields.tsx`, `src/app/admin/pedidos/novo/actions.ts`, `src/components/admin/manual-order-form.tsx`,
`src/components/store/product-card.tsx`, `solar-kit-cta.tsx`, `src/app/(loja)/produto/[slug]/page.tsx` e
`opengraph-image.tsx`. Testes: `tests/db/preco-a-definir.test.ts`, `tests/unit/pendencias.test.ts`.

### 17/12/2026: plano até a virada e documentos em dia

- Plano registrado no topo do `docs/ROADMAP.md`: cadastro com preço e estoque a definir, área de pagamentos (gateway,
com espaço para o Asaas no futuro), banners da home solar, avise-me do produto reativado, gerenciador de menu,
permissão de exportar relatórios, números de gestão, telas no celular, conferência do B3 e varredura completa.
- **Achado:** o checkout ainda oferece o Mercado Pago sem chave para desligar (a decisão de 05/12 não tinha sido
construída). Anotado em "O que ainda falta" como bloqueio da virada.
- README com a situação, a estrutura de pastas e o nome atuais; `.playwright-mcp/` (capturas do navegador de testes)
no `.gitignore`.
- Arquivos: `docs/ROADMAP.md`, `docs/DOCUMENTACAO.md`, `docs/GO-LIVE.md` (Mercado Pago depois da virada), `docs/CONTINUIDADE.md`, `README.md`, `.gitignore`.

### 16/12/2026: proteção contra robôs (Turnstile) e documentos em dia

- **Caixinha "Não sou um robô"** (Cloudflare Turnstile) no login da loja e do painel, em criar conta, em "esqueci a
senha" e no aceite de convite da equipe. A prova vai junto com o formulário e o Supabase confere com a Cloudflare; sem
ela, o servidor já recusa com uma mensagem clara. A cada envio a caixa gera uma prova nova, então errar a senha e
tentar de novo funciona sem recarregar a página. Fica desligada enquanto `NEXT_PUBLIC_TURNSTILE_SITE_KEY` estiver vazia
(desenvolvimento e testes).
- **Convite da equipe:** a senha passou a seguir a mesma regra do resto do sistema (letras e números, nada óbvio, sem o
e-mail); antes só exigia 8 caracteres. Se o login no fim do convite falhar, a pessoa vai para o login do painel com o
e-mail preenchido e o aviso de que o acesso já foi criado.
- **Documentos:** tirada a pendência do ícone da aba (já usa o sol) e a das páginas legais (já existem), entrada
repetida do histórico removida, GO-LIVE com as migrations até a 0077 e com Vercel Pro e Supabase Pro contratados.
- Arquivos: `src/lib/captcha.ts`, `src/components/captcha.tsx`, `src/app/entrar/actions.ts`, `src/app/entrar/page.tsx`,
`src/app/entrar/recuperar/page.tsx`, `src/components/store/signup-form.tsx`, `src/app/admin/entrar/page.tsx`,
`src/app/admin/sessao/route.ts`, `src/app/convite/[token]/actions.ts` e `page.tsx`, `tests/unit/captcha.test.ts`,
`.env.example`, `docs/GO-LIVE.md`, `docs/ROADMAP.md`, `README.md`.

### 09/12/2026: tour guiado (no lugar do quadro de boas-vindas)

- **Driver.js** (pacote novo): o tour escurece a tela, destaca o elemento real e mostra um balão com Próximo/Voltar; passo
sem elemento visível é pulado (o mesmo roteiro serve para computador e celular).
- **Equipe:** no 1º acesso ao Painel começa sozinho (loja, áreas, as telas do menu dela, Mais no celular). Ao terminar ou
sair, não volta (staff_users.onboarded_at). De novo: **Geral → 🧭 Ver o tour** (/admin?tour=1).
- **Dono:** o tour termina no checklist "Configure a sua loja"; cada item abre a tela com `?guia=1`, que mostra o guia
daquela tela (lojas, áreas, categorias, produtos, estoque, equipe, perguntas, banners, metas).
- **Cliente:** na 1ª visita à home (depois de escolher a loja): áreas, loja, categorias, busca, conta, sacola, atendimento;
termina no "Como comprar". De novo: rodapé → **Fazer o tour** (/?tour=1).
- Saíram o quadro de boas-vindas da equipe e a faixa "Primeira vez aqui?" da home. Ficam o checklist e o "Como comprar".
- Arquivos: components/tour/run-tour.ts, components/admin/admin-tour.tsx e admin-tour-gate.tsx, components/store/store-tour.tsx.

### 09/12/2026: onboarding (migration 0077)

- **Equipe:** no Painel, quadro de **boas-vindas** com 4 passos conforme o cargo (painel no celular, avisos, duas etapas
e onde fica o trabalho). Some no "Entendi" (staff_users.onboarded_at, em qualquer aparelho).
- **Dono (Superadmin):** quadro **"Configure a sua loja"** com 10 itens que se marcam sozinhos (lojas, áreas, categorias,
produtos com foto, kits, estoque, equipe, perguntas solares, banners, metas), cada um com atalho; some quando completo.
- **Cliente:** página **/como-comprar** (Mobilidade e Energia solar em 3 passos, pagamento, garantia, ajuda), link no
rodapé e faixa **"Primeira vez aqui?"** na home, que some depois de fechada.
- Arquivos: supabase/migrations/0077_onboarding.sql, components/admin/staff-welcome.tsx, setup-checklist.tsx,
app/admin/onboarding/actions.ts, app/(loja)/como-comprar, components/store/first-visit.tsx.

### 09/12/2026: produto em outra loja na venda manual e GO-LIVE atualizado

- **Venda manual:** cada produto mostra também o saldo das outras lojas ("disp. 0 · outras lojas: Bataguassu: 2"); se
a quantidade passa do disponível, o aviso diz onde tem e como resolver (transferir ou lançar pela outra loja).
- **docs/GO-LIVE.md:** decisões de 09/12 (domínio intellsolarmotors.com.br e servidores da Vercel, contas e custos,
Resend, Turnstile, banco novo com 0001–0076, ordem da virada, cadastro do zero e testes antes de divulgar).

### 09/12/2026: logo nova, ícones, histórico em ordem e salvar sem pular para o topo

- **Logo nova** (INTELLSOLAR · Energia Solar Fotovoltaica): `logo-claro.png` (subtítulo escuro) no site, login, recibo e
proposta; `logo-escuro.png` (subtítulo branco) no painel e na prévia do WhatsApp. **Ícone** da aba e do iPhone = sol.
- **Recibo** com o logo no topo.
- **Histórico do pedido** em ordem de data e hora (criação, alterações e pagamento do site juntos).
- **Meu pedido (cliente):** cada item leva à página do produto.
- **Painel:** ao salvar, a página volta para o mesmo ponto (sem pular para o topo) e o aviso aparece flutuando; o de
sucesso some sozinho. Celular: mais espaço embaixo da chave Solar · Mobilidade · Geral.

### 08/12/2026: nome Intellsolar Motors e endereço oficial

- O nome do site passou de "Intell Solar & Motors" para **Intellsolar Motors** (nome fantasia do CNPJ) em todo o
site, painel, aplicativo, recibo, proposta e textos legais (28 trocas). Endereço da sede nos textos legais conforme o
CNPJ: Av. Tiradentes, 646, Sala 01, Centro, Presidente Venceslau/SP, CEP 19400-097.

### 08/12/2026: textos legais versão 1

- Privacidade, termos, trocas e garantia preenchidos: INTELLSOLAR MOTORS LTDA, CNPJ 57.487.049/0001-38, Av. Tiradentes, 646, Parque São Francisco, Presidente Venceslau/SP, CEP 19400-097; domínio intellsolarmotors.com.br;
encarregado Robson Dias de Souza (intellmotorssolar@gmail.com); e-mails pelo Resend. Pontos [REVISAR] com o padrão mais comum e protetivo
ao consumidor (pedidos guardados 5 anos, chamados 2 anos, foro do domicílio do consumidor). Versão 1 (LEGAL_VERSION
T1-P1), sem o aviso de rascunho. Revisão jurídica fica para depois; mudança de texto = nova versão e novo aceite.

### 08/12/2026: visão das lojas

- Painel → Geral → **🗺️ Visão das lojas** (gestor): cada loja lado a lado com vendas de hoje e do mês, meta e ritmo, e
o que tem a fazer (atrasos, compras, orçamentos sem dono, pedidos para separar e entregar, compromissos de hoje);
**equipe por loja** com as vendas do mês; **estoque comparado** (o que acabou numa loja e tem em outra, com atalho para
transferir). Arquivo: admin/visao-lojas/page.tsx.

### 08/12/2026: relatórios no visual novo

- Relatórios no mesmo estilo do Painel: **gráfico de área da receita dia a dia** (Mobilidade em azul, Solar em laranja),
indicadores com valor grande e linha de tendência, e tabelas mais leves com **barra proporcional** em cada linha
(produtos, categoria, loja, forma de pagamento, vendedor). Impressão e planilha continuam iguais.

### 08/12/2026: produto em outra loja e proposta solar em PDF

- **Site:** quando uma opção do produto acaba na loja escolhida e existe em outra loja que vende pelo site, a página
mostra "📍 Acabou nesta loja, mas tem em outra" com **Comprar desta loja** (troca a loja do site e volta ao produto na
opção certa; a sacola passa a ser dessa loja).
- **Orçamento solar → 📄 Proposta (PDF):** A4 com a loja, o cliente, o sistema (kWp, kit e materiais com garantia),
produção e economia estimadas (pela produção da loja e pela tarifa da conta de luz), retorno, investimento, forma de
pagamento, validade (15 dias), QR e assinaturas. Imprime, salva em PDF e manda pelo WhatsApp (link
/proposta/{código}, sem login, fora da busca).
- Arquivos: lib/site-store.ts (otherStoresStock), produto/[slug]/page.tsx, lib/proposal-data.ts, app/proposta.

### 08/12/2026: comissão paga e instalação reaberta (migration 0076)

- **Desempenho → Equipe (Visão geral):** coluna **Pagamento**. Depois que o mês termina, o gestor clica **Marcar pago**
(com confirmação); fica "✅ pago em …". Se a comissão de um mês já pago mudar depois (vendedor trocado, venda
cancelada), a diferença aparece como **ajuste pendente** e entra no próximo pagamento; o mês antigo fica acertado.
- Trocar o vendedor (pedido) ou o responsável (orçamento solar) de um mês já pago **pede confirmação**.
- **Reabrir uma instalação concluída** (ou cancelar depois de concluída) devolve as peças ao estoque e, com o pedido
ainda Fechado, volta a reservá-las para ele.
- Arquivos: supabase/migrations/0076_comissao_paga_instalacao_reaberta.sql, lib/commission-payouts.ts, admin/desempenho,
admin/pedidos/[id], admin/solar/[id]. Teste: tests/db/comissao-paga.test.ts.

### 08/12/2026: segurança S2 a S4 (menos a proteção contra robôs)

- **Verificação em duas etapas** no painel (aplicativo autenticador): obrigatória para Superadmin e para quem edita Equipe
e cargos ou Configurações (em produção; no desenvolvimento só com MFA_OBRIGATORIA=on). Quem ativou confirma o código ao
entrar. Tela: Painel → Geral → Duas etapas (/admin/seguranca).
- **Senha mais forte** no cadastro e na troca de senha: 8+ caracteres com letras e números, sem o e-mail ou o CPF, fora das
senhas óbvias (lib/password.ts, testado).
- **Cabeçalhos de segurança** (next.config.ts): ninguém abre o site dentro de outro site, nosniff, HTTPS sempre,
Referrer-Policy e Permissions-Policy.
- **Webhook do Mercado Pago:** sem a chave da assinatura, recusa (fora do modo de teste). Publicar a função de novo.
- **Falta:** proteção contra robôs (Cloudflare Turnstile) no cadastro, login e "esqueci a senha", quando a chave chegar.
- **No go-live (Supabase de produção → Authentication):** política de senha (8+, letras e números), proteção contra senhas
vazadas (Pro) e TOTP ligado; Security Advisor sem alertas.

### 08/12/2026: alerta de erros (migration 0075)

- Todo erro do servidor (página, ação do painel ou do checkout, rota) vira um aviso **"⚠️ Erro no site"** no celular dos
Superadmins (o mesmo erro, no máximo 1 vez a cada 30 min) e fica em **Painel → Geral → Erros do site** (30 dias), com o
botão "Enviar alerta de teste". Em desenvolvimento só registra com REPORT_DEV_ERRORS=on.
- Arquivos: supabase/migrations/0075_alerta_erros.sql, src/instrumentation.ts, lib/app-errors.ts, admin/erros.
Teste: tests/db/erros.test.ts.

### 08/12/2026: prévia ao compartilhar, sitemap e robots

- **Prévia padrão** (app/opengraph-image.tsx): logo + "Energia solar e mobilidade elétrica". Os produtos continuam com
a prévia própria (foto e preço). Trocar o logo em public/brand/intellsolar.png atualiza a prévia.
- **sitemap.xml** (páginas públicas + produtos ativos visíveis) e **robots.txt** (painel, conta, checkout, recibos e
comprovantes fora da busca; localhost e *.vercel.app fora da busca inteira).
- Descrição do site passou a citar energia solar e mobilidade.

### 08/12/2026: nota fiscal registrada (migration 0074)

- **Entrada de estoque:** campo **Número da NF** e **Foto ou PDF da nota** da compra (arquivo privado). No histórico
aparece "NF 4412 · 📄 ver a nota".
- **Venda:** no pedido pago e no orçamento solar Fechado, **Nota fiscal nº** (emitida pelo escritório). Sai no recibo e
no histórico do pedido.
- **Emissão de NF pelo sistema:** depois do go-live. Antes, a loja confirma com o escritório/contador: certificado
digital A1, credenciamento na Sefaz (NF-e/NFC-e e CSC) e os dados fiscais dos produtos (NCM, CFOP, CST/CSOSN e regime).
- Arquivos: supabase/migrations/0074_nota_fiscal_registrada.sql, admin/estoque, admin/pedidos, admin/solar,
lib/receipt-data.ts.

### 08/12/2026: razão social e IE na tela de Lojas

- Lojas → cada loja ganha **Razão social** e **Inscrição estadual** (campos da 0070), que saem no cabeçalho do recibo
junto com o CNPJ, o endereço e o fone. Sem razão social, o recibo usa o nome da loja.

### 08/12/2026: entrar e voltar para onde estava

- O "Entrar" do topo e o do menu do celular levam a página atual (com os filtros) para o login: depois de entrar (e-mail,
Google ou cadastro), a pessoa volta para onde estava, por exemplo vendo Energia solar. Arquivos: lib/login-next.ts,
components/store/login-link.tsx, header.tsx, store-menu.tsx. Teste: tests/unit/login-next.test.ts.

### 08/12/2026: painel Geral no visual novo

- Painel Geral: cartões com variação e minigráfico (vendas hoje, no mês, orçamentos abertos, pedidos em andamento),
receita do mês por área em gráfico de área, "Precisa de ação" com tudo junto, metas com ritmo (e por loja), agenda de
hoje e últimas vendas. Peças reaproveitáveis em components/admin/dash.tsx.

### 07/12/2026: relatórios com impressão só das tabelas e planilha

- Relatórios: **🖨️ Imprimir tabelas** imprime só os indicadores e as tabelas do período (A4, sem menu, filtros e
botões; tabela não quebra no meio). **⬇️ Exportar planilha** baixa um CSV que abre direto no Excel (separado por ;,
com acentos), com os indicadores e todas as tabelas da tela, respeitando loja, área, período e o sigilo de cada um.
- Arquivos: components/admin/report-tools.tsx, admin/relatorios/page.tsx.

### 07/12/2026: agenda com responsável, cobrança de atraso e assinatura (migration 0073)

- Compromisso ganha **Responsável** (uma pessoa da loja, além da equipe escalada), que recebe aviso ao ser definido.
- **Atraso:** se passa 30 min do fim sem atualizar o status, a agenda mostra "⏰ atualize", o painel avisa "X
compromisso(s) passaram do horário" e o responsável e a equipe recebem UM aviso no celular. Ninguém muda o status sozinho.
- Painel: "compromissos hoje" não conta mais os concluídos.
- Instalação ligada a um orçamento: a tela da Agenda mostra os **anexos do pedido**, já com "Assinatura do cliente"
escolhido; a equipe escalada pode anexar. O orçamento avisa "falta a assinatura" depois que a instalação dá baixa.
- Arquivos: supabase/migrations/0073_agenda_responsavel_atraso.sql, admin/agenda (form, actions, [id], lista),
area-homes.tsx, app/admin/anexos/actions.ts. Teste: tests/db/agenda-atraso.test.ts.

### 07/12/2026: anexos da venda (migration 0072)

- Pedido e orçamento solar → quadro **Anexos**: recibo de papel, comprovante de pagamento, contrato, assinatura do cliente,
nota fiscal ou outro, em foto, PDF ou Word (até 5 MB; foto do celular é reduzida antes de enviar). Foto aparece em
miniatura, PDF abre ali mesmo ("Ver o PDF aqui"), Word é para baixar. Tirar pede confirmação.
- Arquivos privados (bucket sale-files, links que valem 1 hora). Quem vê os anexos é quem vê a venda (loja e sigilo
entre vendedores, 0072, testado).
- Arquivos: supabase/migrations/0072_anexos.sql, lib/attachments.ts, app/admin/anexos/actions.ts,
components/admin/attachments-block.tsx. Teste: tests/db/anexos.test.ts.

### 07/12/2026: parcelas, o que comprar detalhado e comprovante digital (migration 0071)

- Forma de pagamento: **Parcelas** sempre à mostra, começando em **À vista** (cartão de crédito, boleto e financiamento
de 2x a 48x).
- Quadro **🛒 o que comprar**: separado por loja; em cada peça, os pedidos que esperam (código, cliente, data do
fechamento e quanto falta em cada um) e, para quem lança estoque, **Dar entrada no estoque** ali mesmo (a reserva dos
pedidos é feita sozinha).
- **Comprovante digital:** o recibo de papel tem um **QR code** que abre /comprovante/{código} (sem login; CPF
mascarado). Na tela do recibo, **Enviar pelo WhatsApp** manda o link para o número do cliente.
- Falta: mandar a cópia por **e-mail** ao finalizar a venda (site ou painel). Depende do domínio e do serviço de e-mail
do go-live; o link do comprovante já está pronto para entrar no e-mail.
- Arquivos: supabase/migrations/0071_comprovante_digital.sql, lib/receipt-data.ts, app/comprovante, app/recibo,
components/purchase-needs.tsx, lib/sale-payment.ts (pacote novo: qrcode).

### 07/12/2026: forma de pagamento e recibo da venda (migration 0070)

- Venda manual: **Forma de pagamento** obrigatória (Pix, dinheiro, débito, crédito à vista ou parcelado, boleto à vista
ou parcelado, financiamento, transferência), **parcelas** quando é parcelado e um detalhe opcional.
- Pedido (venda manual ou "combinar com o vendedor") e orçamento solar Fechado: escolher ou corrigir a forma de
pagamento e botão **🧾 Recibo**, que abre o recibo no formato da impressora térmica da loja (80 mm), igual ao modelo
enviado: razão social, CNPJ, IE, endereço e fone da loja; itens; taxa de entrega, desconto e total; forma de pagamento;
vendedor; cliente (nome, endereço, CPF, telefone); data; "Não é um documento fiscal"; linha de assinatura.
Imprime direto ou salva em PDF para mandar no WhatsApp.
- Lojas ganham razão social e inscrição estadual (0070). Presidente Venceslau já veio com os dados do recibo modelo; as
outras lojas mostram o nome e o CNPJ cadastrados até preencher.
- Arquivos: supabase/migrations/0070_pagamento_recibo.sql, lib/sale-payment.ts, components/receipt-paper.tsx,
app/recibo (pedido e solar). Teste: tests/unit/forma-pagamento.test.ts.

### 07/12/2026: metas por pessoa, salário e comissão (migration 0069)

- Tela nova **🏆 Desempenho** (no menu Geral, com abas Visão geral · Mobilidade · Energia solar): cada pessoa vê o próprio mês: vendas de Mobilidade (pagas, sem o
frete, pelo vendedor do pedido) e de Solar (valor fechado, pelo responsável), meta pessoal com ritmo, comissão (ou quanto
falta para liberar) e salário + comissão. Dá para voltar aos meses anteriores.
- Quem tem a permissão nova **"Ver metas, vendas, salário e comissão da equipe"** (embaixo de Equipe e cargos) vê a
tabela de todos; com "editar" em Equipe, configura cada pessoa: salário, % de Mobilidade e de Solar (caixa "mesmo % nas
duas áreas"), mínimo do mês (número de vendas ou valor) e meta por área.
- Sigilo no banco: cada pessoa lê só a própria linha de salário e comissão (0069, testado).
- Arquivos: supabase/migrations/0069_metas_comissao.sql, lib/commission.ts, lib/performance.ts, admin/desempenho.
Testes: tests/unit/comissao.test.ts e tests/db/comissao.test.ts.

### 07/12/2026: o que comprar e reserva automática ao chegar material (migration 0068)

- Quadro **🛒 pedidos fechados aguardando material**: soma, por peça (e por loja), quanto comprar para atender os
pedidos solares Fechados, com o código de cada pedido. Aparece em Estoque de peças e em Orçamentos; o painel Solar
mostra "X pedido(s) fechado(s) aguardando material · comprar Y" com atalho para o quadro.
- **Material que chega reserva sozinho:** a entrada no estoque (ou transferência recebida) completa a reserva dos pedidos
que esperavam aquela peça na mesma loja, do mais antigo para o mais novo. O botão "Verificar estoque e reservar" fica
para casos que ficaram para trás.
- Arquivos: supabase/migrations/0068_material_chega_reserva.sql, components/admin/purchase-needs.tsx, admin/estoque,
admin/solar (lista e pedido), admin/area-homes.tsx. Teste: tests/db/compras.test.ts.

### 07/12/2026: materiais do orçamento solar (migration 0067)

- Orçamento solar → quadro **Materiais do orçamento**: além do kit, adiciona peças e materiais já cadastrados (com
quantidade e preço; sem preço, usa o do cadastro; a mesma peça soma). Mostra o estoque da loja do pedido em cada opção
e tem atalho para cadastrar material novo.
- **Valor sugerido** = kit + materiais, sem mão de obra. Botão **Usar na proposta** preenche a Proposta (some a mão de obra).
- **Fechado reserva kit + materiais** juntos; orçamento sem kit também reserva. Mudar os materiais de um pedido Fechado
refaz a reserva. O quadro "Peças do kit" virou **Reserva no estoque**, com o botão **Verificar estoque e reservar**
(use quando chegar o material que faltava). Depois que a instalação dá baixa, os materiais não mudam mais.
- Arquivos: supabase/migrations/0067_materiais_orcamento_solar.sql, lib/solar-materials.ts, admin/solar/[id] e
admin/solar/actions.ts. Teste: tests/db/materiais.test.ts.

### 07/12/2026: nome clicável (cartão da pessoa) e loja da venda manual

- **Nome clicável:** clicar no nome de uma pessoa abre um cartão com cargo, lojas, e-mail, WhatsApp e desde quando está
na equipe (cliente: o nome; contato só para quem vê Clientes; nunca números de venda). Já vale no "Criado/Alterado por"
de todas as telas, no histórico de alterações, no histórico e no vendedor do pedido e no responsável do orçamento solar.
Telas novas usam o mesmo componente: components/admin/person-link.tsx (servidor: app/admin/pessoa/actions.ts).
- **Histórico do pedido** mostra quem fez cada passo; a troca de vendedor aparece como "Vendedor → Fulano (antes: Beltrano)".
- **Venda manual em "Todas as lojas"**: pergunta em qual loja foi a venda antes de abrir o formulário (antes ia sempre
para a loja principal). O servidor exige a loja.

### 05/12/2026: vendedor da venda e sigilo entre vendedores (migration 0066)

- Pedido ganha o **vendedor**. Venda manual: o campo **Vendedor** já vem com quem está lançando e dá para trocar (lançar
a venda de um colega). Compra do site nasce sem vendedor.
- Pedido → quadro **Vendedor**: atribuir ou trocar. Venda manual ainda não entregue: cargo com "Trocar o vendedor de venda
manual em andamento". Venda entregue ou cancelada e compra do site: só cargo com "Atribuir e trocar o vendedor de qualquer
venda" (gestor). A troca fica no histórico do pedido.
- Equipe e cargos: **permissões especiais** embaixo de Pedidos e de Energia solar (ver a equipe toda; trocar vendedor;
atribuir e trocar de qualquer venda; trocar o responsável de qualquer orçamento).
- **Sigilo:** sem "ver a equipe toda", a pessoa vê só as vendas e os orçamentos dela e os do site ainda sem dono. Quem
garante é o banco (0066). Os cargos que já existiam ganharam "ver a equipe toda", menos o Vendedor.
- Energia solar: novo orçamento pelo painel com **Responsável** (já vem quem cadastra). Depois de Fechado, só o gestor
troca o responsável (o banco recusa os outros).
- Vendas manuais antigas: vendedor = quem lançou.
- Arquivos: supabase/migrations/0066_vendedor_e_sigilo.sql, lib/sellers.ts, lib/permissions.ts, lib/auth.ts,
admin/equipe, admin/pedidos (novo e [id]), admin/solar (novo e [id]), components/admin/manual-order-form.tsx.
Teste: tests/db/vendedor.test.ts.
- Falta (próximos dias, ROADMAP de 05/12): relatórios, painel inicial e metas ainda somam a loja toda para quem tem
acesso; passam a respeitar o sigilo junto com as metas por pessoa.

### 25/11/2026: painel de gestão com metas do mês (migration 0065)

- Geral → **🎯 Metas do mês** (/admin/metas): meta mensal de cada loja para Mobilidade (vendas pagas) e Energia
solar (valor fechado). Tabela store_goals (só a equipe lê; escrita pelo servidor, quem tem Lojas → editar).
- Cartão de meta (components/admin/goal-card.tsx, lib/goals.ts): vendido / meta, %, barra, quanto falta por dia
(contando hoje) e **previsão de fechamento pelo ritmo do mês**; sem meta, só a previsão.
- Painel Mobilidade: cartão da meta do mês. Painel Solar: meta, **funil** (recebidos → em análise → enviados →
fechados, conversão, em negociação, kWp no mês) e aviso de **peças faltando para kits vendidos**. Painel Geral:
**faturamento do mês** (Mobilidade + Solar) contra a meta somada, cartão por área e tabela **por loja**.
- Testes: tests/unit/metas.test.ts e tests/db/metas.test.ts.

### 25/11/2026: peças do kit reservadas no fechamento e baixadas na instalação (migration 0064)

- Pedido solar com kit que vira **Fechado**: reserva as peças do kit na loja do pedido (só o que houver; o que falta
fica anotado). **Instalação concluída** na Agenda (compromisso de instalação ligado ao pedido): as peças saem do
estoque com o custo médio do momento (inventory_movements.solar_quote_id). Falta peça na prateleira: a conclusão é
recusada com o nome da peça. Pedido que sai de Fechado: a reserva volta. Tabela solar_quote_parts; funções
solar_quote_reserve_parts / release / consume; gatilhos em solar_quotes e appointments.
- Pedido solar: campo **Kit vendido** em Valores da venda (trocar o kit de um pedido fechado exige voltar o status) e
quadro **Peças do kit** (precisa, reservado, faltam, saiu na instalação; custo das peças e lucro bruto com Custo e
margem).
- Cadastro do kit: quadro **Estoque e custo do kit** (quantos kits dá para montar na loja do seletor, custo das peças,
margem sobre o preço, tabela por peça).
- Testes: tests/db/kit-reserva.test.ts (3).

### 25/11/2026: produção do kit combinada por loja (migration 0063)

- Produção estimada na página do kit, pela melhor fonte: (1) **geração medida** da loja (kWh por kWp por mês, campo em
Lojas), (2) **irradiação da cidade** da loja (CRESESB SunData, × 30 × 80%), (3) só os cartões regionais. A loja é a que
o site mostra; o cartão da região dela fica destacado (UF → região, lib/kit.ts regionOfUF).
- Médias regionais trocadas pelos valores do Atlas Brasileiro de Energia Solar (INPE, 2017): Sul 4,44 · Sudeste 4,95 ·
Centro-Oeste 5,08 · Norte 4,82 · Nordeste 5,48 kWh/m² por dia; a fonte aparece na página.
- Testes em tests/unit/kit-pagina.test.ts.

### 25/11/2026: página do kit solar no site (ROADMAP B2, parte 2)

- A página de um kit (produto da área Solar com composição) ganhou, abaixo da compra: **O que vem no kit** (tabela
peça, resumo técnico e quantidade), aviso de **estrutura de fixação não inclusa** quando o kit não tem estrutura,
**Produção estimada por região** (kWp × irradiação média × 30 × 80%; valores em lib/kit.ts SOLAR_REGIONS), nota de
material elétrico complementar, **um bloco por peça** (foto, descrição, especificações e selo de garantia) e **Por que
comprar com a gente**. Referência: prints do cliente e meugerador.com.br.
- Tudo vem da composição (kit_items) e da ficha das peças. As peças continuam fora do site; a página lê só os campos
que mostra (lib/kit-public.ts, chave de serviço). Teste: tests/unit/kit-pagina.test.ts.
### 25/11/2026: valor pago no estoque inicial do cadastro

- Cadastro de produto e "+ Nova variação": campo **Valor pago / un.** ao lado do estoque inicial (opcional, com
máscara de dinheiro). A entrada "Estoque inicial no cadastro" grava o custo e o produto já nasce com custo médio
(0059), sem cair em "Itens sem custo". Sem valor: como antes (informe depois em Estoque → Informar custo).

### 25/11/2026: relatórios (geral, mobilidade e energia solar)

- Painel → **📈 Relatórios** (/admin/relatorios) nas três áreas; a tela segue a área: Solar, Mobilidade ou as duas
(Geral, com faturamento total). Período: este mês (padrão), mês anterior, 30/90 dias, este ano ou datas escolhidas
(horário de Brasília, lib/report-period.ts). Segue a loja do seletor. Botão Imprimir / PDF.
- Mobilidade: faturamento, pedidos, ticket, frete, descontos; com a área Custo e margem: custo das mercadorias (custo
médio gravado em cada saída de venda, 0059), lucro bruto, margem e unidades vendidas sem custo. Tabelas: produtos mais
vendidos (com lucro), por categoria, por loja e por forma de pagamento.
- Energia solar (0062): vendido no período (closed_at), kWp, R$ por kWp, ticket, conversão dos pedidos recebidos,
em negociação, não fecharam; tabelas por vendedor, loja, tipo de imóvel e motivos de não fechar.
- Sem migration. Teste: tests/unit/report-period.test.ts.
### 24/11/2026: valores da venda solar (migration 0062)

- Pedido de energia solar → quadro **Valores da venda**: proposta (R$), potência (kWp), valor fechado (R$) e, quando
"Não fechou", o motivo. Informar o valor fechado marca o pedido como Fechado; o botão "Fechado" sozinho pede o valor.
- O banco grava **closed_at** ao ir para Fechado e apaga se sair (gatilho solar_quotes_closed_at). Pedidos fechados
antes da 0062 receberam closed_at = última atualização; o valor pode ser completado no pedido.
- Lista de pedidos: coluna **Valor** (fechado em verde ou proposta) e quadros **Fechado neste mês** (horário de
Brasília) e **Em negociação** (soma das propostas enviadas). Base do relatório de energia solar.
- Testes: tests/db/solar-valor.test.ts.

### 24/11/2026: tipo de loja e categorias por área no cadastro (migration 0061)

- Painel → Lojas → **O que esta loja atende**: mobilidade e energia solar (padrão), só mobilidade ou só energia solar.
Etiqueta "Só solar" / "Só mobilidade" na lista. A loja principal atende sempre as duas (regra no banco).
- Site: a escolha de loja ("Sua loja") e a loja do site só consideram as lojas que atendem a área que a pessoa está vendo
(lib/stores.ts storesForArea, usada em getOnlineStores). Loja escolhida que não atende a área: o site usa a principal.
- Cadastro de produto: a lista de categorias segue a área do painel (Solar = categorias de energia solar, incluindo
Peças solares; Mobilidade = de mobilidade; Geral = todas). O produto existente sempre mostra a categoria dele.
- Testes: tests/db/tipo-de-loja.test.ts e tests/unit/lojas-area.test.ts.

### 24/11/2026: informar custo do estoque que já existe (migration 0060)

- Estoque → **Informar custo** (botão no topo e link no quadro "Itens sem custo"): lista os itens da tela, primeiro os
que têm saldo e não têm custo, com um campo de custo por unidade para cada. Salva todos de uma vez; só os preenchidos.
- Não muda o saldo. Cada custo vira uma movimentação de quantidade 0 ("Custo informado" ou "Custo corrigido") com quem
fez; o valor só aparece para quem tem a área Custo e margem. Custo igual ao atual não grava nada.
- Com uma loja escolhida, vale para ela; em "Todas as lojas", escolhe uma loja ou todas.
- Precisa de **Custo e margem → Ver e editar**. Função set_stock_cost (só o servidor chama); testes em tests/db/custo.test.ts.

### 24/11/2026: custo de compra, custo médio e margem (ROADMAP C1, migration 0059)

- **Entrada de estoque** ganhou valor pago por unidade, frete (total) e impostos e outros (total), todos opcionais.
O custo por unidade = (pago × quantidade + frete + impostos) ÷ quantidade.
- **Custo médio ponderado por loja** (tabela store_stock_cost, mantida pelo gatilho inventory_cost): entrada com custo
recalcula; entrada sem custo, ajuste para cima e devolução não mudam. Toda saída (venda, venda manual, ajuste para baixo,
transferência) grava o custo médio do momento em inventory_movements.unit_cost_cents: é o custo da mercadoria vendida
dos relatórios. Transferência leva o custo da origem para o destino. Estoque antigo sem custo assume o custo da primeira
entrada com custo.
- **Tela de Estoque** (Solar e Mobilidade): colunas Custo médio e Margem (vermelho abaixo de 10%, amarelo até 25%),
quadros de valor do estoque pelo custo, lucro bruto possível e itens com saldo sem custo; histórico mostra o custo.
- **Privacidade**: nova área de permissão **Custo e margem** (módulo costs) em Equipe → Cargos. Sem ela, a pessoa lança
o custo na entrada mas não vê custos nem margens. store_stock_cost só é lida por quem tem essa área e só das lojas dela;
visitante e cliente nunca leem (teste tests/db/custo.test.ts).

### 24/11/2026: estoque da Solar separado da Mobilidade

- Painel → Solar ganhou **Estoque de peças**: placas, inversores, cabos, estruturas e outros materiais (produtos de
categorias fora do site). Entrada, ajuste, transferência e histórico funcionam como no estoque da Mobilidade.
- Painel → Mobilidade → **Estoque** passa a mostrar só os produtos da loja (sem peças solares).
- Kits solares não aparecem em nenhum dos dois: não têm estoque próprio, são montados com as peças.
- A tela é a mesma (/admin/estoque) e segue a área escolhida no painel; um aviso de estoque que abre um item
específico mostra o item em qualquer área. Arquivos: src/app/admin/estoque/page.tsx, src/app/admin/layout.tsx,
src/lib/admin-area.ts.

### 24/11/2026: ajustes para a apresentação (sombra, garantia, linhas e endereço pelo CEP)

- Sacola e checkout: a sombra do botão principal ("Continuar para entrega" e o de finalizar) era sempre laranja, mesmo
na Mobilidade (botão azul). Agora segue a cor da área. Arquivos: src/app/(loja)/carrinho/page.tsx,
src/components/store/checkout-form.tsx.
- Página do produto: garantia cadastrada só com o número ("12") aparece como "12 meses"; sem garantia, a frase fica só
"Assistência técnica própria". Na página do kit (que não tem frete nem CEP) sobravam duas linhas seguidas sem nada no meio:
saiu uma. Arquivo: src/app/(loja)/produto/[slug]/page.tsx.
- Orçamento solar: o cliente digita o CEP e o site preenche rua, bairro, cidade e UF (ViaCEP); falta só o número. Se o CEP
não for encontrado, os campos ficam em branco para preencher à mão. O endereço continua salvo num campo só
("Rua, número - bairro"). Arquivo: src/components/store/solar-quote-form.tsx.

### 24/11/2026: peças e composição do kit (B2, parte 1)

- **Migration 0058:** categories.site_visible ("Aparece no site"); product_hidden() e as regras de leitura pública de
  categorias, produtos, variações e fotos escondem o que é de categoria fora do site (a equipe continua vendo); tabela
  kit_items (kit, peça, quantidade, unidade un/m/par/kit; não apaga peça usada em kit); categoria "Peças solares".
- **Peças:** produtos de categoria fora do site. A ficha muda com o tipo (placa, inversor, estrutura, cabo, proteção,
  outro), gravado em specs.tipo_peca (src/lib/kit.ts: PART_KINDS, PART_SPECS). Painel → Solar → Peças e materiais
  (/admin/produtos?tipo=pecas); a lista vazia mostra o ícone e o texto de cada tipo de lista.
- **Composição do kit** (tela do kit, src/components/admin/kit-composition.tsx e src/app/admin/produtos/kit-actions.ts):
  adicionar, mudar quantidade/unidade e tirar peças. A ficha do kit (potencia_kwp, placas_qtd, placa_w, inversor,
  area_m2) é calculada por computeKitSpecs e gravada no kit; salvar uma peça recalcula os kits que usam ela
  (src/lib/kit-server.ts). A geração estimada continua digitada.
- **Site:** getCategories ignora categorias fora do site também para a equipe logada.
- **Testes:** tests/unit/kit.test.ts (5) e tests/db/pecas.test.ts (9). Teste no navegador: placa 620 W + inversor 3 kW,
  kit 4 + 1 = 2,48 kWp, 4 placas de 620 W, cerca de 10,8 m²; placa a 600 W recalcula para 2,4 kWp; visitante não vê a peça.

### 24/11/2026: visual por área

- **Cor de marca por área:** o layout da loja põe o marcador .theme-mobilidade quando a área é Mobilidade; o globals.css
  troca --color-brand para azul (como o painel). --color-on-brand (texto sobre a marca: escuro na Solar, branco na
  Mobilidade) e --color-brand-tip (ponta clara das barrinhas de especificação) também seguem a área.
- **Troca de área em tela cheia** (src/components/store/area-switch.tsx): sol geométrico (12 raios + núcleo) ou raio de duas
  peças com faíscas; as peças entram (pieceIn) enquanto a página carrega e saem (pieceOut) quando ela fica pronta.
  Mínimo de 0,9 s montado. Desenhada direto no body (portal), acima de tudo. Com "menos movimento", só aparece e some.
- **Homologação:** a Intell não faz. Home solar com 3 passos; a agenda não oferece mais o tipo "Homologação".
- **Painel → Banners da home solar:** não mostra mais a "Janela ao abrir o site" (é só da home de mobilidade).

### 24/11/2026: painel separado por área (Solar, Mobilidade, Geral)

- **Chave da área** no topo do menu do painel. A escolha fica guardada no aparelho (cookie painel_area) e acompanha a página
  aberta. Ao trocar, a pessoa vai para a tela inicial da área. Arquivos: src/lib/admin-area.ts (áreas, telas de cada área,
  barra do celular), src/lib/admin-area-server.ts (lê a área no servidor), src/components/admin/admin-area.tsx (chave e menu).
- **Menu:** Painel e Notificações sempre; Solar = Orçamentos, Agenda, Kits, Categorias de kits, Perguntas do formulário,
  Home solar: banners e kits; Mobilidade = Pedidos, Liberação de vendas, Cupons, Produtos, Categorias, Estoque, Home e destaques;
  Geral = Clientes, Suporte, Lojas, Áreas atendidas, Equipe e cargos, Configurações. Cada área só aparece se o cargo tiver
  pelo menos uma tela dela; com uma área só, a chave não aparece.
- **Telas comuns filtradas pela área:** Produtos/Kits e Categorias pela área da categoria; Banners pela área do banner (mais
  os de "todas"). Subir e descer trocam só com o vizinho que aparece na mesma tela.
- **Telas iniciais:** Solar e Geral em src/app/admin/area-homes.tsx; a de Mobilidade continua em src/app/admin/page.tsx.

### 23/11/2026: chamadas entre as áreas e troca de área mais clara

- **Troca de área (chave ☀️ Energia solar | 🛵 Mobilidade):** ao tocar, aparece uma camada com o ícone e o nome da área até
  a página nova ficar pronta (no mínimo meio segundo); as duas homes ficam pré-carregadas; a chave não aceita outro toque
  durante a troca.
- **Dica da chave:** "Novo: toque aqui para trocar…", uma vez só por aparelho; espera a janela da primeira visita fechar e
  some ao tocar ou em 8 segundos.
- **Chamadas cruzadas** (uma área apresenta a outra, como o "conheça também" das grandes lojas): bloco grande no fim de cada
  home; linha "Nossas áreas" no rodapé de todas as páginas; cartão "Conheça também" no fim da página do produto (longe do
  botão de comprar); cartão no pedido pago (só depois do pagamento confirmado) e no orçamento solar enviado.
  Componente: src/components/store/cross-area.tsx.

### 23/11/2026: agenda de instalação

- **Painel → Agenda:** semana e mês (no celular, lista por dia). Tipos: 🔎 visita técnica, ☀️ instalação, 🧽 manutenção e
  📋 homologação. "Só os meus" mostra só os compromissos em que você está escalado.
- **Novo compromisso:** tipo, loja, data e hora, duração, cliente, WhatsApp, endereço e a **equipe escalada**. No pedido de
  orçamento solar, os botões **Agendar visita técnica** e **Agendar instalação** já trazem os dados do cliente.
- **Andamento:** agendado → em andamento → concluído (ou cancelado). Quem está escalado também muda o andamento, mas não a data.
- **Avisos no celular:** quem é escalado recebe aviso ao ser escalado, quando o compromisso é remarcado ou cancelado, e um
  **lembrete às 18h da véspera**. Para o cliente: **Avisar o cliente no WhatsApp**, com a mensagem pronta.
- **Quem organiza:** cargos com a área **Agenda** (Equipe e cargos). Instaladores não precisam da área: veem os próprios
  compromissos em "Minha agenda".

### 23/11/2026: primeira visita em 2 passos e código do orçamento

- **Primeira visita:** a janela pergunta primeiro **"O que você procura?"** (Energia solar ou Mobilidade elétrica) e depois
  **"Onde você está?"** (a loja). Quem chega por uma página de energia solar já começa pela loja.
- **Código do orçamento solar:** cada pedido tem um código como **SOL-7K3F9Q** (no lugar de #1, #2…). Ele aparece para o cliente
  e no painel, e dá para buscar por ele. Não revela quantos pedidos a loja recebe.
- **Painel → Energia solar:** clicar em qualquer lugar da linha abre o pedido.

### 23/11/2026: energia solar, a loja solar e os pedidos de orçamento

- **Duas áreas no mesmo site:** no topo, a chave **☀️ Energia solar | 🛵 Mobilidade**. Cada área tem o seu menu, o seu
  catálogo, os seus banners e o seu WhatsApp (cada loja pode ter um WhatsApp só de energia solar: Painel → Lojas).
- **Kits solares:** cadastre em Painel → Produtos, numa categoria com "Área do site: Energia solar" (Painel → Categorias). A
  ficha técnica muda sozinha para kit (potência em kWp, geração por mês, placas, inversor, área no telhado). Kit nunca tem
  sacola: o preço aparece como "a partir de" e o botão é **Pedir orçamento deste kit**. A venda fecha pelo WhatsApp.
- **Home da energia solar:** vitrine com os kits, "Peça o seu orçamento em 1 minuto", banners da área (Painel → Home e
  destaques → "Área do site"), como funciona, perguntas frequentes e as lojas.
- **Pedido de orçamento:** sem conta no site. A pessoa escolhe o tipo de imóvel, envia a foto ou o PDF da conta de luz (ou
  digita o valor) e responde às perguntas daquele tipo de imóvel. A conta de luz fica num arquivo privado.
- **Painel → Energia solar:** os pedidos (leads) com status, a conta de luz, "Assumir", anotação interna e "Chamar no
  WhatsApp"; **Novo orçamento** (cliente que chegou direto pelo WhatsApp) e **Perguntas do formulário**.
- **Quem vê:** quem tem a área **Energia solar** no cargo, só nas lojas da pessoa; recebe aviso no celular a cada pedido.
- **Privacidade:** os orçamentos entram em "Baixar meus dados"; ao excluir a conta, o lead fica sem nome, contato e conta de luz.

### 23/11/2026: loja escolhida, atendimento com o nome da loja e vitrine sem esgotados

- **Primeira visita:** com duas ou mais lojas no site, aparece a janela **"Onde você está?"** para a pessoa escolher a
  loja pelo CEP, pela localização do aparelho ou pela lista. Dá para fechar com "Só olhando".
- **Antes de comprar ou conversar:** pôr na sacola, abrir o WhatsApp e ir ao checkout pedem a loja confirmada. Assim
  ninguém escolhe um produto que está esgotado na loja onde vai comprar.
- **Posição da loja no mapa:** campo novo em Painel → Lojas. Com ele, o botão "Usar minha localização" sugere a loja
  mais perto (a localização do cliente fica só no aparelho dele) e o mapa da página da loja mostra o ponto exato.
- **Atendimento:** o botão de ajuda passa a dizer "Fale com a Intell Presidente Venceslau" (nome da loja escolhida),
  com o sol da logo da Intell.
- **Vitrine da home:** produto esgotado na loja escolhida some dos destaques e volta sozinho quando repõe. No catálogo
  ele continua aparecendo, com o selo "Esgotado".

### 22/11/2026

- **Ensaio do banco do zero aprovado.** As 45 migrations subiram num projeto Supabase vazio sem erro. O ensaio achou
  que cargos e permissões só existiam no `seed.sql` (que o `db push` não roda): um banco de produção novo ficaria sem
  Superadmin. Corrigido com `supabase/migrations/0046_base_data.sql` (idempotente), aplicada no ensaio e no
  desenvolvimento. Detalhes em `docs/GO-LIVE.md` seção 1.

### 22/11/2026 (LGPD, trocas e garantia: item F1 do ROADMAP)

- **Textos legais** (rascunho v0, para o jurídico): `docs/legal/` (privacidade, termos, trocas e devoluções, garantia).
  Viram as páginas `/privacidade`, `/termos`, `/trocas-e-devolucoes` e `/garantia`, com links no rodapé e faixa de
  "Rascunho em revisão" enquanto a versão for 0.
- **Garantia por produto** (`0047`): campo no cadastro do produto e "Garantia padrão da loja" em Configurações (começa com
  "12 meses", o que o site já dizia); a página do produto mostra a do produto ou a padrão.
- **Aceite dos Termos e da Política** (`0048`): caixinha obrigatória no cadastro e ofertas opcional; quem ainda não aceitou a
  versão vigente passa por `/aceitar-termos` ao entrar (e-mail e Google) e antes do checkout; histórico de aceites que só o
  servidor grava. Versão vigente em `src/lib/legal-version.ts` (um teste compara com `docs/legal/`).
- **Barra de cookies:** aceitar ou recusar; "Cookies" no rodapé reabre; analytics só com "Aceitar" (`analyticsAllowed()`).
- **Minha conta → Privacidade** (`0049`): ofertas liga/desliga, "Baixar meus dados" (.json) e "Excluir minha conta" (digitar
  EXCLUIR; bloqueada com pedido em andamento e para a equipe). A exclusão apaga o que é pessoal, mantém pedidos e aceites
  (obrigação legal) e chamados sem contato, e desativa o login.
- Testes: 57 de funções e 59 de banco (inclui garantia, aceite e exclusão de conta).

### 21/11/2026

- **Roteiro de go-live** (`docs/GO-LIVE.md`): produção vai nascer em contas novas da loja (Supabase, Mercado Pago,
  Vercel Pro, Google, domínio); o ambiente atual continua como desenvolvimento. Inclui ensaio do banco do zero,
  ordem dos passos, segredos e a rotina de migrations com dois ambientes.
- **Página de cada loja (multiloja fase 3).** `/lojas` lista as lojas que vendem pelo site e `/lojas/[slug]` mostra
  endereço, mapa, horário, WhatsApp, os produtos em estoque naquela loja e o botão "Comprar nesta loja"; o rodapé ganhou
  "Como chegar e horários →". Páginas com título, descrição e dados de endereço para aparecer em buscas locais no Google.
  Arquivos: `src/app/(loja)/lojas/page.tsx`, `src/app/(loja)/lojas/[slug]/page.tsx`, `src/lib/store-pages.ts`,
  `src/components/store/footer.tsx`.
- **Transferência de estoque entre lojas (multiloja fase 3).** Painel → Estoque ganhou o botão "Transferir" (com 2 ou
  mais lojas): escolhe a loja de origem, a de destino e a quantidade; sai de uma e entra na outra na hora, com o
  registro "para …" / "de …" no histórico das duas. Só sai o disponível (reservado para pedido não sai) e é preciso ter
  acesso às duas lojas. Testado no localhost com um produto inativo e desfeito. Arquivos:
  `supabase/migrations/0045_stock_transfer.sql`, `src/app/admin/estoque/page.tsx`,
  `src/app/admin/estoque/actions.ts`, `src/lib/inventory.ts`, `src/lib/supabase/database.types.ts`.
- **Ambiente local refeito.** `.env.local` apontando para o Supabase de produção (chave de teste do Mercado Pago,
  push desligado) e `http://localhost:3000/**` liberado nas Redirect URLs do login.

### 28/10/2026

- **Correção urgente: saída de estoque recusada (multiloja).** Desde a etapa 2 (0031), toda saída de estoque era
  recusada pelo banco: venda paga pelo site, venda manual e ajuste para baixo. A regra "estoque não fica negativo"
  era conferida no número da saída (ex.: -2) antes de somar com o saldo da loja. Agora a saída é somada ao saldo
  primeiro e a regra confere o resultado. Pedido pago pelo site nesse intervalo pode ter ficado "aguardando
  pagamento" (a verificação automática confirma depois da correção) ou ter expirado (aparece como "pagou depois de
  expirar" no histórico do pedido). Achado no teste automatizado da 3d-2. Arquivo:
  `supabase/migrations/0039_fix_stock_exit.sql`.
- **Regressivo automatizado do multiloja** (Playwright): estoque, venda manual, cancelamento, pedidos por loja, site
  e celular. Resultado e pendências em `docs/MULTILOJA.md`.
- **Pedido no painel mostra a loja.** O detalhe do pedido mostra "🏬 loja" no topo; o endereço e o horário de
  retirada e a assinatura das mensagens de WhatsApp vêm da loja do pedido (antes eram sempre os de Presidente
  Venceslau). Arquivo: `src/app/admin/pedidos/[id]/page.tsx`.
- **Produtos mostram o estoque da loja escolhida.** Na lista e na edição do produto, "Disponível" segue o seletor de
  loja; em "Todas as lojas" é a soma, e a edição mostra o saldo de cada loja embaixo. Arquivos:
  `src/app/admin/produtos/page.tsx`, `src/app/admin/produtos/[id]/page.tsx`, `src/lib/admin-store.ts` (`stockForScope`).
- **Multiloja · etapa 3d-3 (Painel inicial, Liberações e Clientes por loja):** os números do Painel inicial, a
  lista de Liberações e a tela Clientes (com a planilha e a ficha do cliente) seguem a loja escolhida. Com uma loja
  escolhida, Clientes mostra quem comprou ou abriu chamado nela; quem é só de algumas lojas não abre a ficha de
  cliente das outras, nem colando o link. A ficha do cliente assinava "Intell Motors" no WhatsApp (corrigido).
  Arquivos: `src/app/admin/page.tsx`, `src/app/admin/liberacoes/page.tsx`, `src/app/admin/clientes/`,
  `src/lib/customers.ts`.
- **Quem fez e quando (autoria).** Todo cadastro e operação passa a guardar data e hora de criação e da última
  alteração, e quem fez: o nome da pessoa da equipe, "Cliente: fulano", "Visitante do site" ou "Sistema · Mercado
  Pago" / "Sistema · rotina de expirar pedidos". Quem preenche é o próprio banco; o navegador não consegue escolher
  o autor. Onde mexe com dinheiro, estoque ou acesso (produtos e preços, cupons, configurações, áreas e fretes,
  lojas, equipe e cargos) fica também o histórico completo, com o antes e o depois de cada campo. Aparece no rodapé
  das telas de pedido, produto, cupom, área, loja, configurações, chamado e ficha do cliente, e em "Histórico de
  alterações". Registros antigos aparecem como "Criado antes do registro de autoria" ou sem o "por". Desenho em
  `docs/AUDITORIA.md`. Arquivos: `supabase/migrations/0040_autoria.sql`, `src/lib/supabase/server.ts`,
  `src/lib/authorship.ts`, `src/components/admin/authorship.tsx`, `supabase/functions/` (as três e `_shared/mp.ts`).
- **Seletor de loja fica na mesma tela.** Trocar de loja recarrega a tela aberta, com a mesma busca e os mesmos
  filtros (antes, telas de detalhe voltavam para a lista e a busca se perdia). Arquivos:
  `src/components/admin/store-switcher.tsx`, `src/lib/admin-store-actions.ts`.
- **Menu do painel para quem é de uma loja só:** mostra a loja da pessoa (no lugar do seletor) e no Painel inicial;
  títulos de grupo sem nenhum item visível não aparecem mais (ex.: "Catálogo" vazio para o Vendedor); os contadores
  vermelhos de Liberações e Suporte seguem a loja; "estoque mínimo" usa o saldo da loja da pessoa; e cada aviso de
  "Precisa de ação" só aparece para quem pode abrir a tela dele (o vendedor via "estoque mínimo" sem ter acesso ao
  Estoque). Testado com um Vendedor só da Bataguassu. Arquivos: `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`,
  `src/lib/admin-store.ts`, `src/app/admin/clientes/page.tsx`.
- **Multiloja · etapa 3d-4 (avisos por loja):** cada aviso no celular grava a loja de onde veio (pedido, chamado,
  liberação; estoque = loja principal por enquanto) e só vai para quem trabalha nela. O histórico da tela
  Notificações segue a mesma regra, inclusive no banco. Arquivos: `supabase/migrations/0041_store_push.sql`,
  `src/app/api/push/dispatch/route.ts`, `src/app/admin/notificacoes/page.tsx`.
- **Correção: trocar de conta no mesmo celular.** Achado no teste do push por loja: depois de sair e entrar com a conta
  da Bataguassu, o celular continuava recebendo os avisos de Presidente Venceslau (a inscrição do aparelho ficava com a
  conta anterior; só trocava abrindo a tela Notificações ou reinstalando). Agora "Sair" desliga o aparelho da conta
  que saiu, e qualquer tela do painel liga o aparelho a quem entrou. Arquivos: `src/components/admin/push-device.tsx`,
  `src/app/admin/sair/route.ts`, `src/app/admin/notificacoes/actions.ts` (`claimSubscription`),
  `src/app/admin/layout.tsx`, `src/components/admin/mobile-nav.tsx`.
- **Painel inicial mostra os esgotados.** O "Precisa de ação" ganhou "🚫 X item(ns) esgotado(s)" (antes só mostrava os
  que estavam no estoque mínimo). Conta só o que está à venda (produto e variação ativos), segue a loja escolhida e
  leva para Estoque → Esgotados. Arquivo: `src/app/admin/page.tsx`.
- **Chamado (loja e painel):** some o aviso do React "each child in a list should have a unique key" na conversa do
  cliente; datas e prazo do chamado sempre no horário de Brasília (o servidor da Vercel roda em UTC e mostrava a hora
  3 h adiantada); "Intell Motors" trocado por "Intell Solar & Motors" na conversa e nas mensagens de WhatsApp do
  chamado. Arquivos: `src/components/ticket-reply-form.tsx`, `src/app/(loja)/suporte/[id]/page.tsx`,
  `src/app/admin/suporte/[id]/page.tsx`.
- **Datas sempre no horário de Brasília (revisão geral).** O servidor da Vercel roda em UTC: telas que formatavam a
  data sem fixar o fuso mostravam a hora 3 h adiantada no site publicado. Agora há uma função única em
  `src/lib/format.ts` (`fmtDateTime`, `fmtDate`, `fmtDayTime`, `fmtWith`), usada em: pedido (painel e cliente), lista
  de pedidos, estoque, liberações, clientes (lista, ficha e planilha), chamados (painel e cliente, inclusive o "respondemos
  até hoje às…"), Minha conta e o sininho. Também no gráfico de 12 meses do Painel inicial: o rótulo do mês e o mês dos
  pedidos eram calculados em fusos diferentes, e o mês atual podia ficar sem barras nas primeiras horas do mês.
  Arquivos: `src/lib/format.ts`, `src/lib/support.ts` e as telas citadas.
- **Multiloja · etapa 4a (base do site):** o site passa a ler as lojas do banco. WhatsApp, endereço e horário do botão
  flutuante, do rodapé, de Minha conta e do Suporte vêm do cadastro da loja (Painel → Lojas), e não mais de dados fixos
  no código; no pedido e no chamado do cliente, vêm sempre da loja do pedido/chamado. Cada loja ganha "Vende pelo
  site" (só a principal ligada por enquanto) e a conta do cliente guarda a loja preferida. Com uma loja só no site,
  nada muda para o cliente. Arquivos: `supabase/migrations/0042_site_stores.sql`, `src/lib/site-store.ts`,
  `src/lib/store.ts`, `src/app/(loja)/layout.tsx`, `src/components/store/footer.tsx`,
  `src/components/store/whatsapp-float.tsx`, `src/app/(loja)/pedido/[id]/page.tsx`, `src/app/(loja)/conta/page.tsx`,
  `src/app/(loja)/suporte/`.
- **Multiloja · etapa 4b (o cliente escolhe a loja):** com duas ou mais lojas vendendo pelo site, a faixa azul do topo
  mostra "📍 Sua loja: … · Trocar", com a lista das lojas e a busca "Quem entrega no meu CEP?". A loja escolhida
  vale para o estoque mostrado (home, catálogo, produto, carrinho), para o carrinho e o checkout (o pedido sai do
  estoque dela, com as áreas e a retirada dela) e para o WhatsApp de todos os botões. Se a loja não entrega no CEP e
  outra entrega, o site oferece "Comprar em …". A escolha fica no aparelho e, com login, na conta. No painel, Lojas ganhou
  a chave "Vende pelo site" (só a principal ligada por enquanto). Arquivos: `supabase/migrations/0043_checkout_by_store.sql`,
  `src/lib/site-store.ts`, `src/lib/cart.ts`, `src/lib/catalog.ts`, `src/app/(loja)/` (layout, home, catálogo, produto,
  carrinho, checkout, ações), `src/components/store/` (topo, `store-picker`, `site-contact`, consulta de CEP, checkout,
  botões de WhatsApp), `src/app/admin/lojas/`.
- **Multiloja · etapa 4c (avisos, chamados e cupons por loja):** o avise-me passa a ser da loja escolhida no site e
  avisa quando o produto chega nela (a mensagem diz a loja; o mesmo e-mail pode pedir em mais de uma loja). Os avisos
  da equipe "Esgotou" e "Estoque baixo" passam a ser de cada loja e vão só para quem trabalha nela. Chamado aberto
  pelo site vai para a loja do pedido ou para a loja escolhida. Cupons ganham "Vale em" (todas as lojas ou só algumas).
  Arquivos: `supabase/migrations/0044_store_alerts.sql`, `src/app/(loja)/actions.ts`, `src/app/(loja)/suporte/actions.ts`,
  `src/app/admin/cupons/`, `src/app/admin/estoque/page.tsx`, `src/components/store/product-buy.tsx`,
  `src/components/store/site-contact.tsx`.

### 27/10/2026

- **Verificação automática de pagamentos (reconciliação).** A cada 5 minutos o sistema pergunta ao
  Mercado Pago sobre pagamentos em aberto e confirma os que já foram pagos, mesmo se o aviso do
  Mercado Pago não chegou. Botão "Verificar agora no Mercado Pago" no pedido do painel.
  Arquivos: `supabase/functions/mp-reconcile`, `supabase/functions/_shared/mp.ts`,
  `supabase/migrations/0025_mp_reconcile.sql`, `src/app/admin/pedidos`.
  **Configurada e testada em produção** (segredo nas funções + Vault; chamada pelo banco respondeu 200).
- **Correção no aviso do Mercado Pago (webhook).** Se a consulta ao Mercado Pago falhasse, o
  reenvio do aviso era ignorado como repetido. Agora o reenvio é aceito.
- **Convite de equipe por link.** Quem ainda não tem conta recebe um link único (7 dias, uso único)
  para criar o acesso e entrar direto no painel. Lista de convites pendentes com "gerar link novo"
  e "cancelar". Arquivos: `supabase/migrations/0026_staff_invites.sql`, `src/lib/invites.ts`,
  `src/app/convite/[token]`, `src/app/admin/equipe`.
  **Testado em produção** (convite criado, link aberto, conta criada e acesso ao painel liberado).
- **Sair da conta** agora pode voltar para uma página específica (usado no convite).
- **Avise-me pelo sininho.** Quando uma variação volta ao estoque, quem pediu aviso e tem conta
  recebe a notificação na hora, com link para o produto já na opção certa (`?v=`). Textos do
  Avise-me ajustados para não prometer e-mail. Arquivos: `supabase/migrations/0027_stock_alert_notify.sql`,
  `src/components/store/product-buy.tsx`, `src/components/store/notifications-bell.tsx`,
  `src/app/(loja)/produto/[slug]/page.tsx`.
  **Testado em produção** (avise-me cadastrado, entrada de estoque no painel, aviso chegou no sininho na hora).
- **Documentação** criada (este arquivo) e README atualizado.
- **Marca IntellSolar + Intell Motors** (primeira versão, substituída no mesmo dia pela logo única abaixo).
- **Logo única "Intell Solar & Motors".** Uma logo só no topo da loja, rodapé, login, convite e
  lateral do painel. O topo da loja ficou um pouco mais alto em tablet e computador para a logo
  caber legível. Nome do site na aba do navegador: "Intell Solar & Motors". Arquivo:
  `public/brand/intellsolar.png` (o `intellmotors.png` não é mais usado e pode ser apagado).
  Conferido no computador (1440 px) e no celular (360 px).
- **Correção no convite:** o botão "Continuar com o Google" só aparece quando o Google está
  configurado (mesmo critério da tela de login).
- **Cores da logo.** O laranja do site foi ajustado para o tom exato do sol (#FC7A00) e entrou o
  azul do "INTELL" (#00A6F8): faixa de aviso da loja, sininho, ícones de garantia do produto, e o
  painel inteiro em azul (menu, botões, destaques, campos). Cores medidas direto do arquivo da logo.
  Arquivos: `src/app/globals.css`, `src/components/admin/ui.tsx`, `src/components/admin/nav-link.tsx`,
  `src/app/admin/layout.tsx`, `src/components/store/header.tsx`, `src/components/store/notifications-bell.tsx`.
- **Gráficos do Painel em azul** (barras de receita e fatias), seguindo a cor do painel.
  Arquivo: `src/components/admin/dashboard-charts.tsx`.
- **Tela de carregamento com a logo.** A logo aparece em preto e branco e vai ficando colorida de
  baixo para cima conforme a página carrega; ao completar, um brilho laranja e azul. Substitui o
  ícone de raio. Arquivos: `src/components/brand.tsx` (`LogoFill`), `src/components/navigation-loader.tsx`,
  `src/components/page-loader.tsx`.
- **Assinatura "Intell Solar & Motors"** em todas as mensagens prontas de WhatsApp (pedidos,
  liberação de venda, botão do Binho, rodapé, compartilhar produto, convite de equipe) e na
  imagem de prévia de links dos produtos, que agora mostra a logo. Arquivos: `src/lib/store.ts`
  (`STORE.name`), `src/app/(loja)/produto/[slug]/opengraph-image.tsx` e os textos citados.
- **Vitrine da home:** o selo com a foto do Binho ao lado de "Comprar" virou um botão verde de
  WhatsApp (mesmo formato dos outros botões), que abre a conversa já perguntando sobre o produto.
  Arquivo: `src/components/store/hero-actions.tsx`.
- **Painel no celular e app instalável.** Menu fixo embaixo (4 telas principais + "Mais"), topo
  compacto, pedidos em cartões no celular, e o painel instalável como app no Android e no iPhone,
  com convite automático, ícone gerado do sol da logo e aviso de "sem internet". Arquivos:
  `public/painel.webmanifest`, `public/painel-sw.js`, `src/app/pwa/app-icon/route.ts`,
  `src/components/admin/install-app.tsx`, `src/components/admin/mobile-nav.tsx`, `src/app/admin/layout.tsx`,
  `src/app/admin/pedidos/page.tsx`.
- **Selo "Escolha do Binho" visível na lista de produtos do painel.** Etiqueta dourada ⭐ ao lado de
  "Ativo"/"Destaque", filtro "com selo / sem selo" e contador de quantos produtos ativos têm o selo
  (clicável, abre a lista filtrada). Arquivo: `src/app/admin/produtos/page.tsx`.
- **Filtro "Vitrine" nos Produtos** (só destaques, só Escolha do Binho, os dois, nenhum) e contador de
  destaques da home no topo.
- **Painel inteiro responsivo.** Padrão único de tabela responsiva (`rtable` em `src/app/globals.css`):
  no celular cada linha vira cartão. Aplicado em Produtos, Estoque (saldos e movimentações), Clientes,
  Cupons, Categorias e Áreas. Botões com 40 px de altura no celular, filtros em largura total, links
  "Editar" levando ao formulário, Painel inicial com "Precisa de ação" no topo, Suporte e Venda manual
  reorganizados para o celular. Corrigidos: assinatura antiga "Intell Motors" no WhatsApp de Clientes e o
  aviso do avise-me no Estoque (agora sai pelo sininho).
- **Notificações push para a equipe.** Pedido pago, pedido para combinar, pagamento com problema, chamado
  novo, cliente respondeu, estoque baixo/esgotado e entrega fora da área. Tela Notificações (ativar,
  escolher tipos, teste, histórico) e lembrete no Painel inicial. Arquivos: `supabase/migrations/0028_staff_push.sql`,
  `src/app/api/push/dispatch/route.ts`, `src/lib/push.ts`, `src/lib/push-topics.ts`, `src/app/admin/notificacoes`,
  `src/components/admin/push-settings.tsx`, `public/painel-sw.js`.
- **App do painel preso ao painel.** Escopo do app em `/admin`, login próprio em `/admin/entrar` (entrada e
  saída com recarga completa, para o menu aparecer certo), links da loja abrem no navegador. Arquivos:
  `src/app/admin/entrar`, `src/app/admin/sessao/route.ts`, `src/app/admin/sair/route.ts`,
  `src/lib/supabase/middleware.ts`, `public/painel.webmanifest`.
- **Menu da loja no celular em tela cheia** com botão "Painel da loja" para a equipe. Arquivos:
  `src/components/store/store-menu.tsx`, `src/components/store/header.tsx`.
- **Corrigidos nos testes no navegador:** logo esticada no login do painel; convite de instalação cobrindo
  o "Esqueceu a senha"; balão do Binho aparecendo por cima do menu da loja; "Ofertas" sem a cor laranja no
  menu; subtítulo antigo "Intell Motors" na janela de abertura (story) da home.
  Testado: login do painel (redireciona e mostra erro de senha), manifesto com escopo `/admin`, ícones
  (normal, adaptável, iPhone e silhueta da barra), rota de envio de push recusando acesso sem senha,
  menu da loja abrindo, navegando e fechando.
- **Bug corrigido: chamado não abria.** O endereço do site foi salvo no cofre sem `https://`; o aviso de
  "chamado novo" falhava e, como rodava junto com a criação do chamado, derrubava o chamado inteiro.
  Correção em duas frentes (migration `0029_push_never_blocks.sql`): (1) **aviso nunca derruba a operação
  principal** — todos os gatilhos de aviso (push da equipe e avise-me) rodam protegidos; se falharem, chamado,
  pedido, checkout e estoque seguem normalmente; (2) o envio completa o `https://` sozinho. O erro real do
  chamado agora também aparece no log do servidor.
  **Push testado em produção:** chamado criado → aviso gerado → banco chamou o site (200) → entregue a 1
  aparelho. Migration 0029 aplicada.
- **iPhone: barra de status clara no app do painel.** O Next 15 gera só a etiqueta nova de "app em tela
  cheia"; o iPhone ainda precisa da antiga (`apple-mobile-web-app-capable`) para usar a barra translúcida.
  Incluída, e o fundo da página do painel ficou escuro por trás do conteúdo (a área da barra de status e o
  "puxar para baixo" não mostram mais branco). No iPhone é preciso **remover e adicionar o app de novo**,
  porque o iOS lê essas etiquetas só na instalação.
- **Ajustes do teste no iPhone:** topo do painel com um tom único de preto (antes eram dois tons, que pareciam
  uma sombra sob a barra de status); itens do pedido no painel com o preço unitário embaixo do nome no celular
  (três colunas não cabiam); status "informativo" do pedido do cliente com azul legível.
- **Multiloja: desenho para revisão** em `docs/MULTILOJA.md` (decisões: mesmo preço, uma conta Mercado Pago,
  mesmo catálogo com estoque por loja, compra de outra cidade se a loja entregar no CEP).
- **Multiloja · etapa 1 (base no banco):** cadastro de lojas com a Loja 1 (Presidente Venceslau), pedidos,
  movimentações, áreas, chamados, liberações, avise-me e carrinhos ligados à loja, acesso da equipe por loja
  e cupons por loja preparados, área de permissão "Lojas". Sem mudança de comportamento. Arquivo:
  `supabase/migrations/0030_stores.sql`.
- **Multiloja · etapa 2 (estoque por loja):** o estoque de verdade passa a ser por loja (`store_stock`); o
  número da variação vira o total da rede, recalculado sozinho e protegido contra gravação direta. Reserva,
  pagamento, devolução, cancelamento e venda manual mexem no estoque da loja do pedido. Conferência automática
  dos saldos na migration. Arquivo: `supabase/migrations/0031_store_stock.sql`.
- **Código do produto:** número automático e fixo a partir de 1001 (os produtos existentes receberam na ordem
  de cadastro; não pode ser alterado). Aparece na lista e na edição de produtos do painel (busca aceita "1042",
  "#1042" ou "cód 1042") e na página do produto na loja (embaixo do nome e nas especificações). O SKU por
  variação continua opcional. Arquivo: `supabase/migrations/0032_product_code.sql`.
- **Multiloja · etapa 3a (tela Lojas):** `/admin/lojas` (menu Operação, permissão "Lojas") para cadastrar e editar
  lojas: nome, cidade/UF, endereço, WhatsApp, telefone, horário, CNPJ opcional, retirada e ativa/inativa. A loja
  principal não pode ser desativada. Arquivos: `src/app/admin/lojas/`, `src/lib/stores.ts`.
- **Segurança (alerta do Supabase "Security Definer View"):** a view `product_availability` passou a respeitar
  as regras de acesso de quem consulta (`security_invoker`). Regra daqui em diante: **toda view nova deve ser
  criada com `with (security_invoker = true)`**. Arquivo: `supabase/migrations/0033_view_security_invoker.sql`.
- **Multiloja · etapa 3b (seletor de loja):** com mais de uma loja, o painel ganha o seletor "🏬 Loja" (embaixo
  da logo no computador, no topo no celular); a escolha fica salva no aparelho. Pedidos e Áreas atendidas passam
  a mostrar a loja escolhida (em "Todas as lojas", cada linha mostra a loja). Cada loja cadastra as próprias
  áreas; o checkout continua usando só as da loja principal até a etapa 4. Arquivos: `src/lib/admin-store.ts`,
  `src/lib/admin-store-actions.ts`, `src/components/admin/store-switcher.tsx`,
  `supabase/migrations/0034_area_by_store.sql`.
- **Multiloja · etapa 3c (equipe por loja):** em Equipe, cada pessoa tem "Todas as lojas" ou as lojas em que
  trabalha (etiqueta 🏬 na lista; tocar abre a escolha). "Adicionar pessoa" e o convite por link já levam as
  lojas; a mensagem do WhatsApp cita a loja. Quem trabalha numa loja só vê só ela no seletor. Arquivos:
  `src/lib/staff-stores.ts`, `src/components/admin/store-access-picker.tsx`,
  `supabase/migrations/0035_invite_stores.sql`.
- **Multiloja · etapa 3d-1 (regra no banco):** quem é só de algumas lojas não vê nem mexe em pedidos,
  chamados, liberações, movimentações e áreas das outras, nem colando o link (políticas restritivas no banco +
  conferência nas ações de pedido e liberação). Estoque e venda manual exigem acesso à loja principal até a
  3d-2. Arquivo: `supabase/migrations/0036_store_rls.sql`.
  Ajuste (teste com conta da equipe que também comprou): as listas e telas de detalhe de Pedidos, Áreas e
  Suporte passam a filtrar SEMPRE pela loja da pessoa (`storeFilterIds`), com ou sem seletor, para não
  mostrar no painel as compras/chamados que a pessoa fez como cliente em outra loja; e no banco a exceção
  "próprios pedidos" vale só para ler (`0037_store_rls_owner_read_only.sql`).
- **Multiloja · etapa 3d-2 (estoque e venda manual por loja):** a tela Estoque mostra o físico, o reservado e
  o disponível da loja escolhida, e entrada/ajuste vão para ela; em "Todas as lojas" mostra o total da rede
  com o saldo de cada loja embaixo. A venda manual sai do estoque da loja escolhida. O estoque que o site usa
  passa a ser o da loja principal (não a soma), até o site escolher loja na etapa 4. Arquivos:
  `src/app/admin/estoque/`, `src/app/admin/pedidos/novo/`, `supabase/migrations/0038_site_stock_from_principal.sql`.
  Ajuste na revisão (28/10): em "Todas as lojas", o aviso da Entrada sobre clientes no avise-me deixa claro que o
  sininho só dispara se a entrada for na loja principal (a que vende pelo site até a etapa 4).

### Antes de 27/10/2026

Construídos: fundação (banco, login, permissões), loja completa (catálogo, produto, sacola, CEP,
checkout, Pix/cartão/combinar, pedidos, conta, suporte com conversa e fotos, notificações),
painel completo (seção 4), regras de Pix/parcelas, frete por área e por produto, cupons com alcance,
pedido manual, selo e cupom "Escolha do Binho", janela de abertura, vídeo de produto, banner de
celular, prazo de 24 h no suporte. Migrations 0001 a 0024.

---

## 13. Anexo técnico: configurar e publicar

> Esta parte é para quem mexe na infraestrutura. Os comandos são digitados no terminal, na pasta do projeto.

### Publicar mudanças do banco
```bash
npx supabase db push          # aplica as migrations novas no Supabase
npm run db:types              # atualiza os tipos do TypeScript a partir do banco
```

### Publicar as Edge Functions
```bash
npx supabase functions deploy mp-create-payment
npx supabase functions deploy mp-webhook --no-verify-jwt
npx supabase functions deploy mp-reconcile --no-verify-jwt
npx supabase functions deploy pagamento-status   # botão de conexão em Configurações → Pagamentos
```

### Verificação automática de pagamentos (fazer uma vez por ambiente)

1. Gere um segredo aleatório (qualquer texto longo, ex.: rode `openssl rand -hex 32`).
2. Guarde o segredo nas Edge Functions:
   ```bash
   npx supabase secrets set MP_RECONCILE_SECRET=COLE_O_SEGREDO
   ```
3. No Supabase → SQL Editor, rode (trocando os valores):
   ```sql
   select vault.create_secret('https://SEU_REF.supabase.co', 'project_url');
   select vault.create_secret('COLE_O_MESMO_SEGREDO', 'mp_reconcile_secret');
   ```
4. Para conferir se está rodando:
   ```sql
   select * from cron.job_run_details
   where jobid = (select jobid from cron.job where jobname = 'mp-reconcile')
   order by start_time desc limit 10;
   ```
   E as respostas da função: `select * from net._http_response order by created desc limit 10;`

Sem os passos 2 e 3 a rotina fica parada (sem erro) e o botão "Verificar agora" continua funcionando,
porque usa o login do operador.

### Segredos das Edge Functions (resumo)

| Nome | Para quê |
|---|---|
| `MP_ACCESS_TOKEN` | Chave privada do Mercado Pago |
| `MP_WEBHOOK_SECRET` | Confere a assinatura dos avisos do Mercado Pago |
| `MP_TEST_MODE` | `true` em testes (sandbox) |
| `MP_RECONCILE_SECRET` | Autoriza a rotina de verificação automática |

### Variáveis do site (Vercel / `.env.local`)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_MP_PUBLIC_KEY`, `NEXT_PUBLIC_GOOGLE_AUTH` (`on` mostra o login com Google),
`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_DISPATCH_SECRET` (notificações push),
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` (proteção contra robôs; vazio = desligada. A chave secreta fica no Supabase).

### Logo

A logo fica em `public/brand/intellsolar.png` (fundo transparente). Para trocar (ex.: por SVG),
salve o arquivo novo nessa pasta e ajuste `LOGO` em `src/components/brand.tsx` (caminho e medidas
em pixels). Em teste local (`npm run dev`), se aparecer a logo antiga, recarregue a página: o
servidor guarda cópias reduzidas das imagens e atualiza na segunda visita.

### App do painel (PWA)

- **Manifesto** (nome, ícone, cores do app): `public/painel.webmanifest`. Fica fora de `/admin`
  porque o celular baixa esse arquivo sem login.
- **Ícones**: gerados na hora a partir da logo em `/pwa/app-icon?size=192|512|180` (com
  `&maskable=1` para o formato adaptável do Android). Trocou a logo, o ícone acompanha.
- **Service worker**: `public/painel-sw.js`. Não guarda páginas (dados de clientes). Ao mudar o
  arquivo, troque a constante `VERSAO` para os celulares pegarem a nova versão.
- **Instalação só funciona em HTTPS** (a Vercel já é) ou em `localhost`. Pelo IP da rede local
  (ex.: `http://192.168.0.10:3000`) o celular não oferece instalar.
- Quem já instalou e o ícone mudou: no Android atualiza sozinho em alguns dias; no iPhone é preciso
  remover e adicionar de novo.
- **Quem instalou o app antes de 27/10 à noite** (quando o app passou a ficar só em `/admin`): remova e
  instale de novo para pegar o escopo novo.

### Notificações push (fazer uma vez por ambiente)

1. Instale a biblioteca: `npm install`.
2. Gere as chaves (uma vez só; guarde em lugar seguro):
   ```bash
   npx web-push generate-vapid-keys
   ```
3. Na Vercel (e no `.env.local` para testar): `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (Public Key),
   `VAPID_PRIVATE_KEY` (Private Key), `VAPID_SUBJECT` (ex.: `mailto:contato@seudominio.com.br`) e
   `PUSH_DISPATCH_SECRET` (um texto aleatório longo, ex.: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
4. Banco: `npx supabase db push` (aplica a 0028).
5. No SQL Editor do Supabase (com o endereço público do site, **não** localhost):
   ```sql
   select vault.create_secret('https://SEU_DOMINIO', 'site_url');
   select vault.create_secret('MESMO_VALOR_DO_PUSH_DISPATCH_SECRET', 'push_dispatch_secret');
   ```
6. Publique o site, abra o painel no celular, **Mais → Notificações → Ativar** e toque em **Enviar teste**.

Sem os passos 3 e 5 os avisos só aparecem no histórico da tela Notificações. Trocar as chaves VAPID
invalida as inscrições: cada pessoa precisa ativar de novo.

---

## 14. Checklist de entrega (go-live e domínio próprio)

> **Produção em contas novas da loja** (Supabase, Mercado Pago, Vercel, Google): o passo a passo completo, na
> ordem, está em [`docs/GO-LIVE.md`](GO-LIVE.md). Esta lista continua valendo como conferência.

> Tudo o que precisa ser trocado ou conferido no dia de colocar a loja no ar para valer.
> **Mantenha esta lista atualizada:** toda configuração nova que dependa de domínio, chave de produção ou
> dado real da loja entra aqui.

### A. Domínio próprio

- [ ] **Vercel:** ligar o domínio ao projeto (Settings → Domains) e trocar `NEXT_PUBLIC_SITE_URL` para
      `https://dominio` (Production). Publicar de novo depois de trocar.
- [ ] **Supabase → Authentication → URL Configuration:** *Site URL* = `https://dominio` e incluir
      `https://dominio/**` em *Redirect URLs*. Sem isso, login, confirmação de e-mail e "esqueci a senha"
      voltam para o endereço antigo.
- [ ] **Google Cloud** (se o login com Google estiver ligado): incluir `https://dominio` nas origens
      autorizadas do cliente OAuth. O redirect continua sendo `https://bhmorbmeiedtaltiabyy.supabase.co/auth/v1/callback`.
- [ ] **Cofre do Supabase (`site_url`)**, usado pelas notificações push:
      ```sql
      select vault.update_secret((select id from vault.secrets where name = 'site_url'), 'https://dominio');
      ```
      O `project_url` e os segredos (`push_dispatch_secret`, `mp_reconcile_secret`) **não** mudam.
      Sempre com `https://` na frente.
- [ ] **App do painel na equipe:** cada pessoa remove o app antigo, instala de novo por `https://dominio/admin`
      e ativa as notificações de novo (app e notificações ficam ligados ao endereço onde foram instalados).
      Avisar a equipe no dia.
- [ ] Links já divulgados com o endereço antigo (Instagram, WhatsApp, Google): atualizar para o domínio novo.

### B. E-mails da loja (só dá com domínio)

- [ ] Criar conta no serviço de e-mail (ex.: Resend) e **verificar o domínio** (registros DNS que ele pede).
- [ ] **Supabase → Authentication → SMTP:** usar esse serviço. O SMTP padrão do Supabase só entrega para
      a equipe do projeto e tem limite baixíssimo: cadastro, confirmação e "esqueci a senha" dos clientes
      dependem disso.
- [ ] Implementar os e-mails transacionais pendentes (confirmação de pedido, link de liberação, avise-me
      para quem não tem conta). Ver "O que ainda falta".
- [ ] **Vercel:** trocar `VAPID_SUBJECT` para o e-mail da loja (`mailto:contato@dominio`). Hoje pode estar com
      um e-mail pessoal ou o endereço do site; trocar não obriga ninguém a reativar as notificações.

### C. Mercado Pago em produção

- [ ] Trocar as credenciais de teste pelas de **produção** (conta da loja):
      `npx supabase secrets set MP_ACCESS_TOKEN=APP_USR-...` e, na Vercel, `NEXT_PUBLIC_MP_PUBLIC_KEY=APP_USR-...`.
- [ ] Desligar o modo teste: `npx supabase secrets set MP_TEST_MODE=false` (ou remover o segredo).
- [ ] No painel do Mercado Pago (Suas integrações → Webhooks, modo **produção**): URL
      `https://bhmorbmeiedtaltiabyy.supabase.co/functions/v1/mp-webhook`, evento **Order**. Copiar a
      assinatura secreta e salvar: `npx supabase secrets set MP_WEBHOOK_SECRET=...`.
- [ ] **Painel → Configurações → Pagamentos:** conferir "Conectado" com a conta da loja (não TESTUSER) e todas as
      chaves com ✓; ligar Pix e/ou cartão online. Até lá o site vende só com "Combinar com o vendedor".
- [ ] Fazer uma **compra real de valor baixo** (Pix) e conferir: pedido vira "Pago", estoque baixa, push chega.
      Depois cancelar/estornar.

### D. Dados reais da loja

- [ ] **Contato da loja** em `src/lib/store.ts`: WhatsApp, endereço e horário (aparecem no site e nas mensagens).
- [ ] **Painel → Configurações:** desconto do Pix, parcelas, parcela mínima, tempo de reserva, prazo do link
      de liberação, dados do dono (selo Escolha do Binho).
- [ ] **Painel → Equipe e cargos:** revisar em cada cargo as caixinhas de **Exportar** (principalmente "Baixar a
      planilha de clientes", que leva CPF e contatos).
- [ ] **Painel → Configurações → Menu do painel:** desligar o que a loja não vai usar (ex.: cupons, liberação de vendas).
- [ ] **Painel → Áreas atendidas:** CEPs/faixas reais e valores de entrega.
- [ ] **Catálogo:** produtos com fotos, preços e estoque reais; categorias na ordem certa; destaques e banners.
- [ ] **Apagar dados de teste:** pedidos, clientes, chamados, cupons e movimentações criados durante os testes.
- [ ] **Equipe:** cargos revisados, cada pessoa convidada pelo painel, pelo menos 2 superadmins ativos
      (para não ficar trancado se um perder o acesso).

### E. Conferir antes de anunciar

- [ ] Rotinas automáticas ativas: `select jobname, schedule, active from cron.job;` deve listar
      `expire-stale-orders`, `mp-reconcile` e `staff-push-retry`.
- [ ] Compra de ponta a ponta no celular (CEP atendido, CEP fora da área com liberação, retirada).
- [ ] Notificações chegando nos celulares da equipe (Mais → Notificações → Enviar teste).
- [ ] **Proteção contra robôs (Turnstile)**, nesta ordem: (1) Cloudflare → Turnstile → criar o widget com o domínio
      (e `www`); (2) Vercel: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key e publicar de novo; (3) conferir que a caixinha
      aparece em `/entrar` e `/admin/entrar`; (4) só então Supabase → Authentication → Attack Protection → ligar o
      captcha (Turnstile) com a Secret Key. Na ordem inversa, ninguém consegue entrar até a publicação terminar.
- [ ] Plano do Supabase adequado (backups automáticos só nos planos pagos) e plano da Vercel.
- [ ] Política de privacidade / termos (LGPD): as páginas já existem (`/privacidade`, `/termos`, `/trocas-e-devolucoes`,
      `/garantia`, textos em `docs/legal/`). Falta a revisão de quem cuida da parte jurídica da loja.
