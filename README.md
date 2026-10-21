# Intell Motors — e-commerce + CMS

Next.js 15 (App Router) + Supabase (Postgres, Auth, Storage, Edge Functions). Documentos de referência: PRD, modelo de dados e protótipo v3.

## Fase 1 · Fundação — como rodar hoje

Pré-requisitos: Node 20+, Docker Desktop (para o Supabase local), [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
supabase init            # cria supabase/config.toml (as migrations já estão em supabase/migrations)
supabase start           # sobe Postgres, Auth, Storage locais; mostra URL e chaves
cp .env.example .env.local   # cole NEXT_PUBLIC_SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY de `supabase status`
supabase db reset        # aplica 0001..0006 e o seed.sql
npm run db:types         # gera src/lib/supabase/database.types.ts
npm run dev              # http://localhost:3000
```

Primeiro superadmin (uma vez, depois de criar sua conta em /entrar):

```sql
insert into staff_users (user_id, role_id, display_name)
  select u.id, r.id, 'Eduardo' from auth.users u, roles r
  where u.email = 'SEU_EMAIL' and r.name = 'Superadmin';
```

Daí `/admin` abre com o cargo. Qualquer usuário sem linha em `staff_users` é redirecionado para `/`.

### Login com Google (local)
`supabase/config.toml` → `[auth.external.google] enabled = true` com `client_id` e `secret` do projeto Google Cloud.
Redirect autorizado no Google: `http://127.0.0.1:54321/auth/v1/callback` (local) e `https://<ref>.supabase.co/auth/v1/callback` (produção).

### Gate da fase 1
Admin cadastra um produto com foto pelo CMS → aparece na loja. Ainda não existe a tela de produtos: é o próximo passo.

## Estrutura

```
supabase/migrations   0001 base · 0002 catálogo · 0003 comércio · 0004 engajamento · 0005 lógica · 0006 RLS + storage
supabase/seed.sql     cargos, permissões, categorias, áreas atendidas
src/lib/supabase      client (browser) · server (sessão + service role) · middleware (renova sessão, protege /admin e /conta)
src/lib/auth.ts       getUser · getStaff · can(staff, módulo, ação)
src/app/entrar        login/cadastro e-mail + Google (Server Actions)
src/app/auth          callback OAuth · sair
src/app/admin         layout com menu filtrado por permissão · painel
```

## Deploy
Vercel: conectar o repositório; variáveis `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`.
Supabase Cloud: `supabase link --project-ref <ref>` e `supabase db push`. Site URL e Redirect URLs em Authentication → URL Configuration com o domínio final.
