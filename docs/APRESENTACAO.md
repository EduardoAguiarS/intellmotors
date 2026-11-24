# Apresentação para a Intell Solar & Motors

Roteiro para mostrar o projeto à loja antes de finalizar (go-live). Escrito em 24/11/2026.
O site publicado (intellmotors.vercel.app) usa o banco de DESENVOLVIMENTO: o que estiver lá aparece na demonstração.

## 1. Antes da apresentação (checklist)

### Código
- [ ] Terminar ou guardar a branch aberta (pecas-kit, B2 parte 1). Para apresentar, use a main publicada: é a versão estável.
- [ ] Conferir que a última PR mesclada está no ar em intellmotors.vercel.app (rodapé, cores por área, painel por área).

### Dados de teste visíveis no site (banco de desenvolvimento)
- [x] (feito em 24/11: viraram kits de exemplo, sem "(teste)"; preços são de exemplo) Kits com "(teste)" no nome aparecem na home solar (o destaque hoje é o "Kit Solar 4,4 kWp com microinversor (teste)").
      Opção A: renomear e completar como kits de exemplo (nome, fotos, ficha). Opção B: desativar e mostrar a área solar
      só com o formulário de orçamento.
- [x] (feito em 24/11) Categoria "Kits solares (teste)": renomear para "Kits solares" (ou desativar).
- [ ] Pedidos "Teste Claude", compromisso de teste da agenda (SOL-ZXX5JE, 27/11 às 09:00) e pergunta "Teste Claude" do
      formulário solar: cancelar, apagar ou deixar claro que é teste.
- [ ] Peças de teste do B2: placa 620 W e inversor 3 kW (cód. 1013 e 1014) e o "Kit teste B2 2,48 kWp (teste)", inativo. Só aparecem no painel; servem para mostrar a composição do kit.
- [ ] Lojas: Venceslau (principal), Epitácio (sem "Vende pelo site"), Bataguassu (WhatsApp parece faltar o 9; horário em branco).

### Contas e aparelhos
- [ ] Notebook com o site e o painel abertos e logados; celular com o painel instalado (PWA) e notificações ligadas,
      para mostrar o aviso chegando na hora.
- [ ] Um login de demonstração com cargo "Vendedor" (só uma loja) para mostrar que cada cargo vê só o que precisa.
- [ ] Mercado Pago está em TESTE: para mostrar uma compra, usar o cartão de teste do Mercado Pago (nenhum dinheiro de
      verdade). Avisar a loja disso antes.
- [ ] Testar o roteiro inteiro uma hora antes (internet do local, login, celular recebendo aviso).
- [ ] Plano B: prints ou um vídeo curto de cada parte, caso a internet falhe.

## 2. Roteiro da demonstração (20 a 30 minutos)

1. **Site, primeira visita**: "O que você procura?" (Energia solar ou Mobilidade) e "Onde você está?" (loja). Mostrar a
   chave Solar × Mobilidade e a troca em tela cheia (sol e raio). Mobilidade em azul, Solar em laranja.
2. **Mobilidade**: home com vitrine, banner, "Escolha do Binho", página do produto (fotos, barrinhas de potência e
   autonomia, parcelamento, Pix), sacola e checkout (entrega pela área atendida ou retirada na loja), pagamento de teste.
3. **Energia solar**: home solar, "Peça o seu orçamento em 1 minuto", formulário com foto ou valor da conta, perguntas por
   tipo de imóvel. Enviar um pedido de verdade durante a demonstração.
4. **Painel no celular**: o aviso do pedido solar chega na hora. Abrir, assumir, anotar, chamar no WhatsApp.
5. **Painel no computador** (chave Solar | Mobilidade | Geral):
   - Solar: tela inicial (novos, em análise, fechados, agenda da semana), orçamentos, agendar visita técnica ou instalação,
     agenda (semana, mês e lista do celular), lembrete na véspera às 18h para quem foi escalado.
   - Mobilidade: pedidos, liberação de vendas, estoque por loja e transferência entre lojas, cupons, home e destaques.
   - Geral: clientes (LGPD: baixar meus dados e excluir conta), suporte (chamados), lojas, áreas atendidas, equipe e cargos.
6. **Multiloja e cargos**: trocar a loja no seletor; entrar com o login de Vendedor e mostrar o que ele vê e o que não vê.
7. **O que vem a seguir** (seção 3) e **o que precisamos deles** (seção 4).

## 3. O que vem a seguir (para a loja aprovar a ordem)

- **B2, kit montado com peças** (em andamento): cadastro de placas, inversores, cabos e estruturas; o kit puxa a ficha
  sozinho; página do kit com "o que vem no kit", garantias e documentos.
- **Calculadora "qual kit serve para mim"** com economia estimada na cidade do cliente; kits por faixa de consumo;
  perguntas frequentes por tipo de kit.
- **C, custos e relatórios**: custo médio por loja, margem (com permissão separada), relatórios por área e geral,
  exportação para planilha; "valor fechado" nos orçamentos solares.
- **Avaliações do Google** no site (API oficial, por loja).
- **WhatsApp automático** pela API oficial da Meta (pago por mensagem; hoje é mensagem pronta, grátis).
- **Go-live** (docs/GO-LIVE.md): contas da loja (Supabase, Vercel Pro, Mercado Pago produção, Google Cloud, domínio),
  textos legais revisados por advogado, limpeza dos dados de teste.

## 4. Perguntas para levar à loja

- Instalação: a equipe é própria ou terceirizada? Fazem acompanhamento e suporte depois da instalação? (Hoje o site
  promete; só fica se confirmarem.) Homologação: confirmado que NÃO fazem.
- Do site antigo: podem prometer "reduza até 95%" e "orçamento gratuito"?
- Tipos de peça: placa, inversor, estrutura, cabo, proteção e outros cobrem tudo? Usam bateria (sistema híbrido)?
  Trabalham com off-grid?
- Tarifa média de energia (R$/kWh) da região de cada loja.
- Quem pode ver custo e margem? Quais relatórios querem primeiro?
- Lojas: WhatsApp de Bataguassu (9 dígitos?), horários das três lojas, CEP e endereço de Epitácio, quando Epitácio passa
  a vender pelo site.
- Fotos reais de produtos, kits e obras; depoimentos de clientes (com autorização).
- Domínio do site e quem cria as contas de produção (Supabase, Vercel, Mercado Pago, Google) no nome da loja.
- Textos legais: quem é o advogado que revisa (Política de Privacidade, Termos, Trocas e Garantia).
