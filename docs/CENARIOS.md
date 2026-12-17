# Cenários e critérios de aceite

Última atualização: **17/12/2026** (varredura antes da virada, ROADMAP item 10)

Cada linha diz **o que precisa funcionar** e **como sabemos que funciona**. Use esta lista para conferir o sistema antes
de uma mudança grande, antes da virada para produção e sempre que alguém disser "parou de funcionar".

**Como cada cenário é conferido**

| Marca | Significa | Onde |
|---|---|---|
| **F** | teste automático de funções (contas, regras puras) | `tests/unit/`, roda a cada push |
| **B** | teste automático das regras do banco (gatilhos, permissões) | `tests/db/`, roda a cada push |
| **T** | teste automático de tela: abre o site num navegador de verdade, clica e confere | `tests/e2e/`, roda a cada push |
| **M** | conferência manual (navegador, computador e celular) | roteiro da seção 9 |

Tudo que é F, B ou T roda sozinho no GitHub a cada mudança: se algo quebrar, o CI fica vermelho antes de chegar na `main`.

---

## 1. Site: navegar e escolher a loja

| # | Cenário | Critério de aceite | Como |
|---|---|---|---|
| S1 | Abrir a home | Carrega com banners, vitrines e menu; nenhum erro na tela; no celular nada passa da largura | T, M |
| S2 | Buscar um produto | A busca acha pelo nome; produto inativo ou de categoria fora do site nunca aparece | T, B |
| S3 | Abrir a página do produto | Fotos, preço, preço no Pix, parcelas e disponibilidade da loja escolhida | T, F |
| S4 | Produto com preço "a definir" | Mostra "Consulte" e o botão de WhatsApp; não entra na sacola | B, M |
| S5 | Escolher a loja | A escolha fica guardada; o estoque e os preços mostrados são os da loja | T, M |
| S6 | Peça/material solar | Não aparece em lugar nenhum do site (busca, link direto, sitemap) | B |
| S7 | Avise-me | Variação esgotada mostra Avise-me; quando volta (ou o produto é reativado), o aviso chega uma vez só | B |
| S8 | Páginas legais | Termos, privacidade, trocas e garantia abrem com o texto atual | M |

## 2. Site: sacola, conta e compra

| # | Cenário | Critério de aceite | Como |
|---|---|---|---|
| C1 | Pôr na sacola sem login | O item fica guardado no aparelho; não deixa passar do estoque | T, B |
| C2 | Entrar ou criar conta | Pede nome, CPF, nascimento e telefone; aceite dos termos; a sacola se junta à conta | T, B |
| C3 | Checkout pede login e loja confirmada | Sem login vai para Entrar; sem loja confirmada volta à sacola | T |
| C4 | Entrega | Dentro da área calcula a taxa; fora pede liberação; retirada na loja sem taxa | B, F |
| C5 | Cupom | Percentual e valor fixo; recusa vencido, esgotado ou abaixo do mínimo | B |
| C6 | Formas de pagamento | Só aparecem as ligadas em Configurações → Pagamentos; o banco recusa forma desligada | B, F |
| C7 | Combinar com o vendedor | Cria o pedido ligado à loja escolhida, reserva o estoque e abre a página do pedido | T, B |
| C8 | Pix / cartão (quando ligados) | Pago muda o status e baixa o estoque uma vez só; não pago expira e devolve a reserva | B |
| C9 | Minha conta | O cliente vê só os próprios pedidos, endereços e chamados | B, M |
| C10 | Suporte | Abre chamado, conversa, manda foto; a equipe responde e o cliente recebe no sininho | B, M |

## 3. Painel: entrar e permissões

| # | Cenário | Critério de aceite | Como |
|---|---|---|---|
| P1 | Entrar no painel | Login da equipe abre o painel; Superadmin confirma o código de 6 números (duas etapas); cliente sem cargo não entra | T |
| P2 | Menu por cargo | Cada pessoa vê só as áreas do cargo; tela fora do cargo mostra "sem acesso" | T, B |
| P3 | Lojas da pessoa | Cada pessoa só vê e mexe nas lojas dela; gerente só lê onde não é dono | B |
| P4 | Sigilo entre vendedores | Vendedor vê só as próprias vendas e orçamentos (e os novos sem responsável) | B |
| P5 | Exportar | Imprimir/PDF e planilha só com a permissão "Exportar" | B, M |
| P6 | Menu do painel (Superadmin) | Módulo desligado some do menu de todos e a tela diz "módulo desligado" | F, M |
| P7 | Autoria | Telas de cadastro mostram quem criou e quem alterou; dinheiro, estoque e acesso ficam no histórico | B, M |

## 4. Painel Mobilidade

| # | Cenário | Critério de aceite | Como |
|---|---|---|---|
| M1 | Pedidos | Lista com filtros; avançar status (separação → entrega → entregue); cancelar devolve o estoque | B, M |
| M2 | Venda manual | Escolhe a loja, o vendedor já vem preenchido; baixa o estoque da loja | B, M |
| M3 | Produtos | Cadastro com fotos, vídeo, variações, preço e estoque "a definir" | B, M |
| M4 | Estoque | Entrada (com custo), ajuste por contagem, saldo nunca negativo nem abaixo do reservado | B |
| M5 | Transferência | Move o disponível de uma loja para outra; recusa reservado e mesma loja | T, B |
| M6 | Custo e margem | Custo médio por loja; quem não tem a área não vê custo | B |
| M7 | Cupons, áreas, liberações | Criar, desativar; liberar entrega fora da área | B, M |
| M8 | Home e destaques | Banners e destaques só da Mobilidade; "Editar" leva ao formulário | M |

## 5. Painel Energia solar

| # | Cenário | Critério de aceite | Como |
|---|---|---|---|
| E1 | Orçamento pelo site | Formulário com conta de luz; chega no painel e avisa a equipe | B, M |
| E2 | Orçamento no painel | Kit + materiais, valor sugerido, custo estimado e margem (com "Custo e margem") | B, F, M |
| E3 | Proposta em PDF | A4 com a marca, kit com garantias, materiais e investimento; abre no celular e manda no WhatsApp | M |
| E4 | Fechado | Reserva kit + materiais; o quadro 🛒 mostra o que comprar; material que chega reserva sozinho | B |
| E5 | Instalação | Agenda: concluir dá baixa no kit e nos materiais; falta peça não deixa concluir | B |
| E6 | Agenda | Semana, mês e lista; escalar equipe; remarcar; lembrete da véspera | B, F, M |
| E7 | Peças e kits | Kit = peças do estoque; ficha calculada; peça em kit não pode ser apagada | B, F |

## 6. Painel Geral

| # | Cenário | Critério de aceite | Como |
|---|---|---|---|
| G1 | Relatórios | Números do período por área e loja; números de gestão | B, F, M |
| G2 | Desempenho e metas | Cada um vê o próprio; gestor vê a equipe; salário e comissão em sigilo | B, F |
| G3 | Equipe e cargos | Convite, trocar cargo, tirar da equipe; editor de cargo com áreas e permissões especiais | B, M |
| G4 | Lojas | Cadastro, tipo (mobilidade/solar), ativar e desativar | B, M |
| G5 | Configurações | Pix, parcelas, prazos, Pagamentos (gateway), Menu do painel | B, M |
| G6 | Erros | Erros do sistema aparecem para o Superadmin | B |

## 7. Celular

| # | Cenário | Critério de aceite | Como |
|---|---|---|---|
| L1 | Site no celular (390 px) | Nada passa da largura; menu ☰ abre; sacola e checkout usáveis com o dedo | T, M |
| L2 | Painel no celular | Tabelas viram cartões; filtros em largura total; "Editar" desce até o formulário; campos sem zoom no iPhone | T, M |

## 8. Segurança

| # | Cenário | Critério de aceite | Como |
|---|---|---|---|
| X1 | Visitante | Não lê nada privado (pedidos, clientes, custos, materiais, salários) | B |
| X2 | Preço | O total é sempre calculado pelo servidor | B |
| X3 | Arquivos | Conta de luz e anexos só por link temporário, depois de conferir permissão e loja | B, M |

---

## 9. Roteiro da conferência manual

Fazer no computador e num celular (ou no navegador com tamanho de iPhone), com três pessoas:
**Superadmin**, **Vendedor** e um cargo só com **Estoque**.

1. Site: home → busca → produto → escolher loja → sacola → entrar → checkout "Combinar com o vendedor" → pedido.
2. Painel com cada cargo: abrir todas as telas do menu nas três áreas (Solar, Mobilidade, Geral). Conferir que o menu
   mostra só o que o cargo permite e que endereço digitado à mão de tela proibida mostra "sem acesso".
3. Mobilidade: o pedido do passo 1 aparece; avançar até entregue; venda manual; entrada e transferência de estoque.
4. Solar: orçamento do site → materiais → proposta em PDF → Fechado → agendar e concluir a instalação → estoque baixou.
5. Geral: relatórios do período; desempenho; editor de cargo; configurações.

Dados criados para conferir levam **(teste)** ou **Teste Claude** no nome e são apagados no fim.

## 10. Resultado da última varredura

**17/12/2026:** 20 testes de tela passando (no Mac, no modo de desenvolvimento e no de produção, e no GitHub). Achado:
no modo de produção o Superadmin precisa da verificação em duas etapas para abrir qualquer tela do painel (correto);
os testes passaram a entrar com o código. Detalhes no Histórico de `docs/DOCUMENTACAO.md`.
