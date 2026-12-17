# Continuidade: como seguir o projeto numa conversa nova com o Claude

Uma conversa nova (principalmente em guia anônima) NÃO lembra de nada. Este arquivo é o ponto de partida: cole a
mensagem da seção 1 no início e o Claude retoma do mesmo jeito que trabalhamos até 24/11/2026.

## 1. Mensagem para colar no início da conversa

~~~
Projeto IntellMotors (loja Next.js 15 + Supabase + Mercado Pago da Intell Solar & Motors).
Pasta no meu Mac: /Users/eduardo/dev/intellmotors. Leia primeiro, pelo navegador de testes (file://):
docs/CONTINUIDADE.md, CLAUDE.md, docs/ROADMAP.md e o fim de docs/DOCUMENTACAO.md (seção 12, histórico).
Trabalhe como está em docs/CONTINUIDADE.md: scripts longos gravados em /tmp pelo navegador de testes,
eu rodo só comandos curtos no terminal; migrations primeiro no banco de testes; decisões de produto por enquete.
Hoje eu quero: <descreva aqui>.
~~~

Para o Claude conseguir ler e gravar arquivos, a conversa precisa ter o **navegador de testes (Playwright) do Mac**
conectado. Sem ele, o Claude não enxerga a pasta: aí cole os arquivos que ele pedir.

## 2. Como trabalhamos (o método)

- **Ler arquivos**: o Claude abre file:///Users/eduardo/dev/intellmotors/... no navegador de testes (em uma aba nova,
  fechando depois). Pastas abertas assim mostram a lista de arquivos. Leituras grandes: em partes, para o navegador não
  travar (se travar, feche o "Google Chrome for Testing" com Cmd+Q e peça para abrir de novo).
- **Escrever código**: o Claude grava o conteúdo em /tmp (ou um arquivo novo direto na pasta) usando um download do
  navegador de testes (saveAs). Para mudar arquivos existentes, ele grava um script node em /tmp que:
  1. confere TODOS os trechos antes (se faltar um, avisa qual e não muda nada);
  2. troca os trechos e mostra um ✅ por arquivo.
  Você roda só a linha curta, por exemplo: node /tmp/script.js && npx tsc --noEmit
- **Nunca colar blocos longos no zsh**: travam o terminal ("dquote>", "heredoc>"). Blocos curtos podem ser colados.
- **Cuidado com o zsh**: padrões com * precisam de aspas (--include='*.tsx'); "| tail" esconde o andamento e faz o "&&"
  olhar o resultado do tail, não do comando.
- **Testar no navegador**: com o npm run dev rodando, o Claude testa em http://localhost:3000 no navegador de testes
  (logado como você no painel). Ele não digita senha.
- **Commit e PR são seus**: o Claude passa o bloco (testes, tsc, git add dos arquivos certos, commit, push) e o link do
  PR; você faz o merge quando a pipeline do GitHub fica verde.

## 3. Banco de dados (sempre nesta ordem)

- Supabase de DESENVOLVIMENTO: bhmorbmeiedtaltiabyy (é o que o site publicado usa). Supabase de TESTES:
  pmtonejcxeikinsfplbe (testes de banco, arquivo .env.test.local). Produção: ainda não existe (docs/GO-LIVE.md).
- O comando é npx supabase (não está instalado no sistema).
- Migration nova (numerada, com RLS):
  1. npx supabase link --project-ref pmtonejcxeikinsfplbe && npx supabase db push
  2. npm run test:db (sem tail; tudo verde)
  3. npx supabase link --project-ref bhmorbmeiedtaltiabyy (SEMPRE voltar o link para o desenvolvimento)
  4. npx supabase db push (agora no desenvolvimento)
  5. npx supabase gen types typescript --linked > src/lib/supabase/database.types.ts && npx tsc --noEmit
- Não mexer em dados reais sem aprovação. Dados de teste levam "(teste)" ou "Teste Claude" no nome.

## 4. Regras do projeto (CLAUDE.md)

- Atualizar docs/DOCUMENTACAO.md (seção 12, histórico) e docs/ROADMAP.md a cada mudança.
- Datas só por src/lib/format.ts (fuso America/Sao_Paulo). Textos sem jargão. Tabelas do painel com a classe rtable.
- Decisões de produto e negócio: por enquete, antes de construir, e registradas no roadmap.
- Mudanças pequenas e testadas; mostrar no navegador antes do merge.

## 5. Estado em 17/12/2026

- **Na main** (até o merge da branch `outra-loja-onboarding`, 16/12): loja de mobilidade e área solar completas,
  multiloja, painel por área, venda manual com recibo, estoque com custo, metas e comissão, relatórios, permissões finas,
  push, textos legais, duas etapas e proteção contra robôs (Turnstile). Migrations até a **0077**, todas no banco de
  desenvolvimento.
- **Contas da loja:** Vercel Pro e Supabase Pro contratados; projeto de produção ainda não criado; Mercado Pago da loja
  em análise (a virada acontece com o pagamento online desligado).
- **Branch aberta `cadastro-pendentes-e-ajustes`:** plano até a virada no topo do `docs/ROADMAP.md` (cadastro com preço e
  estoque a definir, área de pagamentos, gerenciador de menu, relatórios, telas no celular, varredura completa).
- **Ferramentas desta máquina:** o Claude Code roda direto na pasta (lê, edita, roda testes e git); o navegador de testes
  é o Playwright MCP (capturas em `.playwright-mcp/`, fora do git). Não há `gh`: o merge é feito pelo git e a pipeline é
  acompanhada pela API pública do GitHub.

## 6. Preferências do Eduardo

- Blocos únicos e curtos para o terminal; decisões por enquete; registrar no roadmap antes de construir.
- Ver o resultado no navegador antes do merge; atento a detalhes visuais.
- Não passa senha nem chave no chat. Não quer --force às cegas.
- Respostas diretas; quando diz "você decide", decidir e explicar em uma linha.
