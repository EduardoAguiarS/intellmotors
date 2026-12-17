# Intellsolar Motors — loja online + painel

Loja online e painel de gestão da **Intellsolar Motors** (energia solar e mobilidade elétrica, várias lojas; sede em
Presidente Venceslau/SP). Next.js 15 (App Router) + Supabase (Postgres, Auth, Storage, Edge Functions) + Mercado Pago.

📘 **Documentação completa, em linguagem simples:** [`docs/DOCUMENTACAO.md`](docs/DOCUMENTACAO.md)
(o que existe, regras de negócio, rotinas automáticas, pendências e histórico de mudanças).

## Situação (17/12/2026)

Construído: loja de mobilidade (catálogo, sacola, checkout com CEP, Mercado Pago ou "combinar com o vendedor"), área
solar (orçamento pelo site, kits com peças, materiais, proposta em PDF, agenda de instalação), multiloja, painel por área
(Solar, Mobilidade, Geral) com pedidos, venda manual, recibo, estoque com custo e "o que comprar", metas e comissão,
relatórios, equipe com permissões finas, notificações no celular, textos legais (LGPD), duas etapas no login da equipe e
proteção contra robôs.

**Próximo:** o plano até a virada para a produção (contas da loja) está no topo de [`docs/ROADMAP.md`](docs/ROADMAP.md);
o roteiro da virada, em [`docs/GO-LIVE.md`](docs/GO-LIVE.md). Pendências na seção "O que ainda falta" da documentação.

## Rodar localmente

Pré-requisitos: Node 20+, Docker Desktop (Supabase local), [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
npx supabase start             # sobe Postgres, Auth, Storage locais; mostra URL e chaves
cp .env.example .env.local     # cole as chaves de `npx supabase status`
npx supabase db reset          # aplica todas as migrations e o seed.sql
npm run dev                    # http://localhost:3000
```

Primeiro superadmin (uma vez, depois de criar sua conta em `/entrar`):

```sql
insert into staff_users (user_id, role_id, display_name)
  select u.id, r.id, 'Eduardo' from auth.users u, roles r
  where u.email = 'SEU_EMAIL' and r.name = 'Superadmin';
```

Depois disso, o resto da equipe entra pelo painel (Equipe e cargos → Adicionar pessoa). Quem ainda
não tem conta recebe um link de convite.

## Estrutura

```
supabase/migrations        0001–0084 (cada arquivo começa com um comentário explicando o que faz)
supabase/functions         mp-create-payment · mp-webhook · mp-reconcile · _shared/mp.ts
supabase/seed.sql          cargos, permissões, categorias, áreas atendidas
src/app/(loja)             loja: home, catálogo, produto, sacola, checkout, pedido, conta, suporte
src/app/admin              painel (menu filtrado por permissão; login próprio em /admin/entrar)
src/app/api/push           envio das notificações push da equipe (chamado pelo banco)
src/app/entrar, auth       login, cadastro, recuperação de senha, callback OAuth, sair
src/app/convite/[token]    aceitar convite de equipe
src/app/pwa/app-icon       ícones do app do painel (gerados da logo)
src/lib                    regras compartilhadas (auth, carrinho, pagamento, pedidos, convites…)
src/components             componentes da loja (store/) e do painel (admin/); brand.tsx = logo Intellsolar Motors
public/brand               arquivos da logo (claro e escuro)
public/painel.*            app do painel no celular: manifesto e service worker
tests/unit, tests/db       testes de funções e de regras do banco (Vitest)
tests/e2e                  testes de tela (Playwright), no computador e no celular
docs/DOCUMENTACAO.md       documentação para leigos + histórico de mudanças
docs/ROADMAP.md            plano e decisões (o topo vale até a virada)
docs/GO-LIVE.md            roteiro da produção nas contas da loja
docs/AUDITORIA.md          quem fez e quando (carimbo e histórico das mudanças)
docs/MULTILOJA.md          desenho do multiloja
docs/CONTINUIDADE.md       como retomar o projeto numa conversa nova
docs/legal/                textos legais (privacidade, termos, trocas, garantia)
```

## Publicar

**Site (Vercel):** variáveis `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_MP_PUBLIC_KEY`, `NEXT_PUBLIC_GOOGLE_AUTH`,
`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_DISPATCH_SECRET` (push: ver seção 13 da documentação),
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` (proteção contra robôs no login; vazio = desligada; ver `docs/GO-LIVE.md`, seção 7).

**Banco:**
```bash
npx supabase db push
npm run db:types
```

**Edge Functions:**
```bash
npx supabase functions deploy mp-create-payment
npx supabase functions deploy mp-webhook --no-verify-jwt
npx supabase functions deploy mp-reconcile --no-verify-jwt
npx supabase functions deploy pagamento-status
npx supabase secrets set MP_ACCESS_TOKEN=... MP_WEBHOOK_SECRET=... MP_RECONCILE_SECRET=...
```

**Verificação automática de pagamentos:** além do segredo acima, cadastrar `project_url` e
`mp_reconcile_secret` no Vault do Supabase. Passo a passo na seção 13 da documentação.

**Login com Google:** em Authentication → Providers. Redirect autorizado no Google:
`https://<ref>.supabase.co/auth/v1/callback`. Site URL e Redirect URLs em Authentication → URL
Configuration com o domínio final.

## Convenção

A cada implementação, atualizar `docs/DOCUMENTACAO.md` (seção afetada + Histórico) e este README
quando mudar setup, estrutura ou situação.

## Testes

Testes automáticos com **Vitest** e **Playwright**, rodando no Mac e a cada push no GitHub Actions
(`.github/workflows/testes.yml`). Desenho completo em [`docs/ROADMAP.md`](docs/ROADMAP.md), item G; o que cada teste
garante, por área, em [`docs/CENARIOS.md`](docs/CENARIOS.md).

| Comando | O que testa | Banco |
|---|---|---|
| `npm test` | Funções do código: preço, Pix, parcelas, datas, CEP, CPF, telefone (`tests/unit/`) | nenhum |
| `npm run test:db` | Regras do banco: estoque e transferência, checkout e entrega, cupons, permissões, pagamento e expiração (`tests/db/`) | **só de testes** |
| `npm run test:e2e` | Telas, num navegador de verdade, no computador (1366 px) e no celular (390 px): home, busca, produto, compra "Combinar com o vendedor", login do painel, todas as telas do menu com Superadmin, Vendedor e Estoque, transferência de estoque (`tests/e2e/`) | **só de testes** |

**Testes de tela (Playwright)**
- No Mac, `npm run test:e2e` sobe um site próprio na porta 3100 (pasta `.next-e2e`) ligado ao banco de testes; pode
  rodar com o `npm run dev` (porta 3000) no ar. Na 1ª vez: `npx playwright install chromium`.
- Cada execução cria duas lojas, uma categoria, um produto, um cliente e três pessoas da equipe (prefixo `teste-`)
  e apaga tudo no fim (`tests/e2e/global-setup.ts`). Falhou? Fotos e o passo a passo ficam em `test-results/`
  (`npx playwright show-trace …`); no GitHub, a falha aparece como anotação e o relatório vai como artefato.

**Banco dos testes de banco**
- No Mac: projeto Supabase `intellmotors-testes` (São Paulo), com endereço e chaves no `.env.test.local` (fora do git).
  Para recriar o arquivo: `npx supabase projects api-keys --project-ref pmtonejcxeikinsfplbe -o json` e montar
  `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY` e `SUPABASE_TEST_SERVICE_ROLE_KEY`.
- No GitHub Actions: um Supabase montado do zero a cada execução (todas as migrations + `supabase/seed.sql`).
  Cada push também é um ensaio das migrations num banco vazio.
- **Trava:** os testes se recusam a rodar no banco de desenvolvimento (`bhmorbmeiedtaltiabyy`).

**Regras da casa**
- Cada teste de banco cria os próprios dados (prefixo `teste-`) e apaga tudo no fim (`limpar()` em `tests/db/helpers.ts`).
  Se a limpeza avisar que algo sobrou, corrigir a ordem em `limpar()`.
- **Migration nova:** aplicar também no banco de testes (`npx supabase link --project-ref pmtonejcxeikinsfplbe`,
  `npx supabase db push`) e **voltar o link** para o desenvolvimento (`bhmorbmeiedtaltiabyy`).
- Regra de negócio nova ou alterada → teste novo ou ajustado no mesmo PR.
