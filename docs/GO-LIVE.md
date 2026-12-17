# Go-live — colocar a loja em produção

## ⭐ Decisões de 09/12/2026 (valem sobre o resto deste roteiro)

**Domínio:** `intellsolarmotors.com.br` (e `www`). Registrado no **Registro.br**, titular **INTELLSOLAR MOTORS LTDA**
(CNPJ 57.487.049/0001-38), contato técnico **Fernando Alves Pereira Gois**, **vence em 09/01/2027** (ligar a renovação
automática). Hoje o DNS está na **Cloudflare**; na virada o Fernando troca os servidores **no Registro.br** para
`ns1.vercel-dns.com` e `ns2.vercel-dns.com`, **só depois** de o domínio estar adicionado no projeto da Vercel. O e-mail
antigo do domínio nunca foi usado (pode ser descartado). `intellsolar.com.br` não está configurado (ver se a loja quer
registrar e redirecionar).

**Contas (dono = empresa; senhas no cofre de senhas da loja):**

| Conta | Como | Custo |
|---|---|---|
| **Vercel** ✅ Pro contratado (16/12) | Time **Intell Solar** na conta do Eduardo (o GitHub dele publica os commits; a Vercel Pro só publica commit de membro). Pro com o **cartão da loja**, **1 assento**. E-mail da loja como **Viewer** e como e-mail de cobrança; razão social e CNPJ nas faturas. Desligar "adicionar automaticamente quem faz commit"; aviso de gasto em US$ 50 | US$ 20/mês |
| **Supabase** ✅ Pro contratado (16/12) | Organização da loja (e-mail da empresa), **Pro**, projeto em **São Paulo**, Eduardo como Owner | US$ 25/mês |
| **Resend** | E-mails do sistema (cadastro, senha, pedidos, comprovante). Registros no DNS da Vercel (`send.`, DKIM, DMARC) | grátis até 3.000/mês (100/dia) |
| **Mercado Pago** | ⏸ **Fica para depois da virada** (17/12: conta da loja em análise de documentos do CNPJ). A loja entra no ar com o pagamento online **desligado** (Configurações → Pagamentos, pronto em 17/12; banco novo já nasce desligado) e vende por "Combinar com o vendedor". Quando a conta sair: chaves de produção e webhook (seções 4 e 5) | só taxa por venda |
| **Cloudflare (Turnstile)** | Proteção contra robôs no login (loja e painel), cadastro, "esqueci a senha" e convite (pronta no código em 16/12). Site Key na Vercel, Secret no Supabase Auth; ordem na seção 7 | grátis |

Total fixo ≈ **US$ 45/mês** (+ IOF do cartão internacional). Domínio: anual.

**Banco novo:** começa vazio (nenhum dado atual é real). `supabase db push --dry-run` e depois `db push` com as migrations
**0001 a 0083**; publicar as Edge Functions (`mp-webhook` exige `MP_WEBHOOK_SECRET` em produção). Em
**Authentication**: política de senha (8+, letras e números), proteção contra senhas vazadas, MFA (TOTP) ligado.
**Security Advisor** sem alertas.

**Ordem da virada:**
1. Contas: Supabase da loja → migrations → Edge Functions e segredos.
2. Vercel: importar o `intellmotors` no time Intell Solar, variáveis de produção, primeiro deploy.
3. Domínio no projeto da Vercel → Fernando troca os servidores no Registro.br (pode levar algumas horas).
4. Resend (domínio verificado) → SMTP no Supabase Auth. Turnstile (seção 7: Vercel primeiro, Supabase depois). Push (VAPID). Pagamento online **desligado** em Configurações → Pagamentos (o Mercado Pago entra depois, seções 4 e 5).
5. Primeiro acesso: o Superadmin ativa as **duas etapas** (obrigatórias em produção).
6. **Cadastro do zero:** lojas (razão social, CNPJ, IE, endereço do CNPJ: Av. Tiradentes, 646, Sala 01, Centro) →
áreas e frete → configurações (e o menu do painel: desligar o que a loja não usa) → categorias → produtos e fotos → kits e peças → estoque inicial (com NF) → equipe
(convites, cargos, comissão e metas) → perguntas do formulário solar → banners.
7. **Testes em produção antes de divulgar:** compra real pequena (Pix e cartão) e estorno; cadastro e "esqueci a senha"
chegando por e-mail; aviso no celular; recibo e comprovante pelo QR; proposta solar; login com Google (se usar).
8. Divulgar.

> **Produção nasce em contas NOVAS, da própria loja:** Supabase, Mercado Pago, Vercel, Google e domínio.
> O código continua no mesmo repositório do GitHub (no e-mail do Eduardo).
>
> O ambiente que existe hoje vira o **ambiente de desenvolvimento** e continua existindo depois do go-live:
> Supabase `bhmorbmeiedtaltiabyy`, Mercado Pago com credenciais de teste, Vercel pessoal e lojas de teste
> (ex.: Bataguassu). Por isso **não há "reset"**: produção começa vazia, só com a estrutura.
>
> Escrito em 21/11/2026. **Mantenha atualizado:** toda configuração nova que dependa de conta, chave ou domínio
> entra aqui. A seção 14 da `DOCUMENTACAO.md` continua valendo como conferência.

---

## 0. Visão geral

| Peça | Desenvolvimento (hoje) | Produção (da loja) |
|---|---|---|
| Código | GitHub `EduardoAguiarS/intellmotors` | **o mesmo repositório**, branch `main` |
| Banco, login, arquivos | Supabase `bhmorbmeiedtaltiabyy` | Supabase **novo**, na organização da loja |
| Pagamentos | Mercado Pago, credenciais de **teste** | Mercado Pago da loja, **produção ativada** |
| Site | Vercel pessoal (`intellmotors.vercel.app`) | Vercel da loja, plano **Pro**, domínio próprio |
| Login com Google | cliente OAuth atual | cliente OAuth no Google Cloud da loja |
| Push da equipe | sem a chave privada (perdida na Vercel) | **chaves VAPID novas** |

Ordem recomendada: **1** ensaio → **2** contas → **3** banco → **4** Edge Functions → **5** Mercado Pago →
**6** push → **7** login → **8** Vercel → **9** dados reais → **10** conferência. A seção **11** é a rotina depois
que tudo estiver no ar.

> ⚠️ **O "link" do Supabase CLI decide para qual banco vão os comandos** (`db push`, `functions deploy`,
> `secrets set`). Para saber em qual projeto a pasta está ligada: `cat supabase/.temp/project-ref`.
> Desenvolvimento = `bhmorbmeiedtaltiabyy`. Sempre volte o link para o desenvolvimento ao terminar algo em produção.

---

## 1. Ensaio do banco do zero (fazer ANTES, sem pressa)

> ✅ **Feito em 22/11/2026** (projeto descartável `intellmotors-ensaio`): as 45 migrations (0001–0045) subiram
> num banco vazio sem erro. **Achado:** cargos e permissões só existiam no `seed.sql`, que o `db push` não roda;
> um banco novo ficaria sem o cargo Superadmin e ninguém entraria no painel. **Corrigido** com a
> `0046_base_data.sql` (cria Superadmin, Vendedor e Estoque com as permissões do seed; não mexe no que já existe),
> aplicada no ensaio e no desenvolvimento. Conferido no ensaio: loja principal, 3 rotinas automáticas, 3 buckets,
> 3 cargos (Estoque 4 permissões, Vendedor 10, Superadmin pode tudo). Categorias e áreas atendidas continuam só no
> seed (banco local): em produção, cadastrar pelo painel (seção 9). **Atenção:** o ensaio foi criado em East US por
> engano; o projeto de produção precisa ser criado em **South America (São Paulo)**.

As migrations foram aplicadas uma a uma ao longo do tempo, num banco que já tinha dados. Antes do dia, confirmar que
**todas passam de uma vez num banco vazio**.

1. Criar um projeto Supabase **descartável** (pode ser na conta do Eduardo, plano gratuito).
2. Ligar e simular:
   ```bash
   npx supabase link --project-ref REF_DO_ENSAIO
   npx supabase db push --dry-run     # deve listar 0001 até a última migration
   npx supabase db push
   ```
3. Se alguma falhar: anotar qual e o erro, corrigir com uma **migration nova** (nunca editar uma migration que já foi
   aplicada no desenvolvimento) e repetir num projeto descartável novo.
4. Conferir no SQL Editor do projeto de ensaio:
   ```sql
   select name, is_default, active from stores;               -- a loja principal existe?
   select jobname, schedule, active from cron.job;            -- expire-stale-orders, mp-reconcile, staff-push-retry
   select id, public from storage.buckets;                    -- buckets de fotos criados?
   select name from roles order by name;                      -- cargos (Superadmin etc.)
   ```
5. O `db push` **não** roda o `supabase/seed.sql`. Conferir o que o seed cria (ex.: categorias, configurações) e
   decidir se produção precisa disso. Se precisar, cadastrar pelo painel ou criar uma migration.
6. Apagar o projeto de ensaio e voltar o link:
   ```bash
   npx supabase link --project-ref bhmorbmeiedtaltiabyy
   ```

---

## 2. Contas da loja

- [ ] **E-mail da loja** que vai ser dono de todas as contas abaixo (não usar e-mail pessoal).
- [ ] **Cofre de senhas da loja** (ex.: Bitwarden, 1Password) para guardar cada chave e senha deste roteiro.
      Variáveis secretas da Vercel **não podem ser vistas de novo** depois de salvas.
- [x] **Supabase:** (Pro contratado, 16/12) organização da loja; Eduardo convidado como membro com permissão de administrar. Plano **Pro**
      recomendado: backups diários, e projetos gratuitos são pausados depois de um tempo sem uso.
- [x] **Vercel:** (Pro contratado, 16/12) time da loja no plano **Pro**, com o Eduardo como membro. Motivos: uso comercial, e no plano
      gratuito (Hobby) a Vercel bloqueia o deploy quando quem fez o commit não é o dono da conta.
- [ ] **Mercado Pago:** conta da loja (a que recebe o dinheiro). Se o Eduardo for mexer nas credenciais, adicioná-lo
      como colaborador.
- [ ] **Google Cloud** (se o login com Google for usado): projeto no nome da loja.
- [ ] **Domínio** registrado no nome/CNPJ da loja (ex.: Registro.br).

---

## 3. Banco de produção (Supabase da loja)

1. Criar o projeto na organização da loja, região **South America (São Paulo)**. Guardar a **senha do banco** no cofre.
2. Ligar a pasta e aplicar a estrutura:
   ```bash
   npx supabase link --project-ref REF_PROD
   npx supabase db push --dry-run     # conferir a lista: 0001 até a última
   npx supabase db push
   ```
3. Anotar no cofre: **URL** (`https://REF_PROD.supabase.co`), chave **anon** e chave **service_role**
   (Project Settings → API Keys).
4. **Continue ligado em produção** para as seções 4 a 6. Elas também usam o link.

O **primeiro superadmin** só dá para criar depois do site no ar (seção 8): criar a conta em `/entrar` e rodar no SQL
Editor de **produção**:
```sql
insert into staff_users (user_id, role_id, display_name)
  select u.id, r.id, 'NOME' from auth.users u, roles r
  where u.email = 'EMAIL' and r.name = 'Superadmin';
```

---

## 4. Edge Functions, segredos e verificação automática de pagamentos

Ainda ligado em produção:

```bash
npx supabase functions deploy mp-create-payment
npx supabase functions deploy mp-webhook --no-verify-jwt
npx supabase functions deploy mp-reconcile --no-verify-jwt
npx supabase functions deploy pagamento-status   # quadro "Conexão" e teste antes de ligar, em Configurações → Pagamentos

npx supabase secrets set MP_ACCESS_TOKEN=APP_USR-...        # Access Token de PRODUÇÃO (seção 5)
npx supabase secrets set MP_WEBHOOK_SECRET=...              # assinatura do webhook (seção 5)
npx supabase secrets set MP_RECONCILE_SECRET=$(openssl rand -hex 32)
```

- **Não** criar `MP_TEST_MODE` em produção (ou deixar `false`).
- Guardar no cofre o valor gerado do `MP_RECONCILE_SECRET` (veja com `npx supabase secrets list` só o nome; por isso
  gere antes num terminal, copie e use o mesmo texto aqui e no Vault).

No **SQL Editor de produção**:
```sql
select vault.create_secret('https://REF_PROD.supabase.co', 'project_url');
select vault.create_secret('MESMO_VALOR_DO_MP_RECONCILE_SECRET', 'mp_reconcile_secret');
```

---

## 5. Mercado Pago da loja

> ⏸ **Depois da virada** (decisão de 17/12): enquanto a conta da loja não for aprovada, o pagamento online fica desligado
> em Configurações → Pagamentos. As Edge Functions podem ser publicadas na virada mesmo assim (não fazem nada sem chave).

> Situação em 21/11/2026: a aplicação "Intell Motors Site" (conta do Eduardo) **nunca teve o ambiente de produção
> ativado**; o site de desenvolvimento usa as credenciais de teste dela. Produção usa a conta da loja.

1. Na conta da loja: **Suas integrações → Criar aplicação** (Checkout Transparente) ou usar uma existente.
2. Na aplicação: **Produção → "Ative o ambiente de produção" → Começar** e preencher o formulário.
3. **Credenciais de produção:** Public Key (`APP_USR-…`) → Vercel `NEXT_PUBLIC_MP_PUBLIC_KEY`;
   Access Token → `MP_ACCESS_TOKEN` (seção 4).
4. **Webhooks (modo produção):** URL `https://REF_PROD.supabase.co/functions/v1/mp-webhook`, evento **Order**.
   Copiar a assinatura secreta → `MP_WEBHOOK_SECRET` (seção 4).
5. **Ligar no painel:** Configurações → **Pagamentos** (com o Superadmin). O quadro "Conexão" precisa mostrar
   "Conectado" com a conta **da loja** (não `TESTUSER…`) e todas as chaves com ✓. Ligar Pix e/ou cartão e salvar:
   o sistema testa a conexão de novo e só liga se estiver tudo certo (e recusa o modo de teste na produção).
6. Compra real de valor baixo no Pix para conferir (seção 10).

---

## 6. Notificações push da equipe

O banco é novo, então é a hora certa de gerar **chaves novas** (ninguém está inscrito ainda).

```bash
npx web-push generate-vapid-keys
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # PUSH_DISPATCH_SECRET
```

- Guardar **Public Key, Private Key e o PUSH_DISPATCH_SECRET no cofre antes de colar na Vercel**.
- Vercel (seção 8): `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:contato@DOMINIO`,
  `PUSH_DISPATCH_SECRET`.
- SQL Editor de **produção** (endereço público do site, nunca localhost):
  ```sql
  select vault.create_secret('https://DOMINIO', 'site_url');
  select vault.create_secret('MESMO_VALOR_DO_PUSH_DISPATCH_SECRET', 'push_dispatch_secret');
  ```

**Terminou as seções 3 a 6? Volte o link para o desenvolvimento:**
```bash
npx supabase link --project-ref bhmorbmeiedtaltiabyy
cat supabase/.temp/project-ref     # deve mostrar bhmorbmeiedtaltiabyy
```

---

## 7. Login (Supabase Auth), e-mails e Google

No painel do Supabase de **produção**:

- [ ] **Authentication → URL Configuration:** *Site URL* = `https://DOMINIO`; *Redirect URLs* = `https://DOMINIO/**`.
      Não colocar `localhost` em produção (isso fica só no desenvolvimento).
- [ ] **Authentication → SMTP:** serviço de e-mail com o domínio verificado (ex.: Resend). Sem isso, cadastro,
      confirmação e "esqueci a senha" dos clientes não chegam. Detalhes na seção 14-B da `DOCUMENTACAO.md`.
- [ ] **Login com Google** (se for usar):
  1. Google Cloud da loja → APIs e serviços → Credenciais → **ID do cliente OAuth** (aplicativo da Web).
  2. *Origens autorizadas:* `https://DOMINIO`. *URIs de redirecionamento:* `https://REF_PROD.supabase.co/auth/v1/callback`.
  3. Supabase → Authentication → Providers → **Google**: colar ID e segredo do cliente.
  4. Vercel: `NEXT_PUBLIC_GOOGLE_AUTH=on`.
- [ ] **Proteção contra robôs (Turnstile)**, **nesta ordem** (na ordem inversa ninguém entra até a publicação terminar):
  1. Cloudflare → **Turnstile → Add widget**: nome "Intellsolar Motors", domínios `DOMINIO` e `www.DOMINIO` (e o
     endereço `.vercel.app` do projeto, para testar antes da virada), modo **Managed**. Guardar Site Key e Secret Key
     no cofre.
  2. Vercel: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key (seção 8) e **publicar de novo** (a variável entra na
     publicação).
  3. Abrir `/entrar` e `/admin/entrar` e ver a caixinha "Sucesso".
  4. Supabase → **Authentication → Attack Protection → Enable Captcha protection**: provedor **Turnstile**, colar a
     **Secret Key**.
  5. Testar: entrar, criar conta e "esqueci a senha". O desenvolvimento continua sem captcha (variável vazia).

---

## 8. Vercel da loja

1. No time da loja (Pro): **Add New → Project → importar `EduardoAguiarS/intellmotors`**. Para o repositório aparecer,
   o app da Vercel no GitHub do Eduardo precisa dar acesso a ele para o time da loja.
2. **Environment Variables (Production):**

   | Variável | Valor |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://REF_PROD.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon de produção |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role de produção (**Sensitive**) |
   | `NEXT_PUBLIC_SITE_URL` | `https://DOMINIO` |
   | `NEXT_PUBLIC_MP_PUBLIC_KEY` | Public Key de **produção** |
   | `NEXT_PUBLIC_GOOGLE_AUTH` | `on` (ou vazio, sem Google) |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | seção 6 |
   | `VAPID_PRIVATE_KEY` | seção 6 (**Sensitive**) |
   | `VAPID_SUBJECT` | `mailto:contato@DOMINIO` |
   | `PUSH_DISPATCH_SECRET` | seção 6 (**Sensitive**) |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Site Key do Turnstile (seção 7) |

3. **Settings → Domains:** ligar o domínio; conferir que `NEXT_PUBLIC_SITE_URL` usa ele; publicar de novo.
4. Criar o primeiro superadmin (seção 3) e convidar a equipe pelo painel (pelo menos **2 superadmins**).

O projeto pessoal da Vercel **continua** como desenvolvimento, com as variáveis do Supabase de desenvolvimento.
Os dois publicam a cada push na `main`; por isso a regra da seção 11 (migration primeiro, código depois).

---

## 9. Dados reais da loja

- [ ] **Textos legais (docs/legal/)**: preencher os **[A PREENCHER]** (razão social, CNPJ, endereço da sede, domínio,
      e-mail de privacidade e nome do encarregado), mandar os 4 textos ao **jurídico da loja**, resolver os **[REVISAR]**
      e publicar como **versão 1** (é a versão que o cliente aceita no cadastro).

Nada do desenvolvimento vem junto: produtos, fotos (Storage), clientes, pedidos, cupons e lojas de teste ficam no banco
de desenvolvimento. Se quiser reaproveitar o catálogo, isso precisa ser planejado à parte (exportar e importar).

- [ ] **Lojas (Painel → Lojas):** a principal é criada pelas migrations com os dados de Presidente Venceslau; conferir
      e editar. Para cada loja: **horário**, **WhatsApp com 9 dígitos**, **endereço que o Google encontra** (testar no
      Google Maps: a página `/lojas/[slug]` mostra o mapa pelo endereço), "Retirada" e "Vende pelo site".
- [ ] **Endereço da página de cada loja (slug):** o painel não edita. Conferir em `/lojas` **antes** de divulgar ou de o
      Google indexar. Para trocar (SQL Editor de produção):
      `update stores set slug = 'bataguassu' where name = 'Intell Bataguassu';`
- [ ] **Contato reserva do código** em `src/lib/store.ts` (usado só se o banco não responder): WhatsApp, endereço, horário.
- [ ] **Painel → Configurações:** desconto do Pix, parcelas, parcela mínima, tempo de reserva, prazo do link de
      liberação, dados do dono (selo Escolha do Binho).
- [ ] **Painel → Áreas atendidas:** CEPs e valores de entrega reais, por loja.
- [ ] **Catálogo:** categorias, produtos com fotos, preços, estoque inicial por loja, destaques e banners.

---

## 10. Conferência antes de anunciar

- [ ] `select jobname, schedule, active from cron.job;` lista `expire-stale-orders`, `mp-reconcile` e `staff-push-retry`.
- [ ] **Compra real de valor baixo** (Pix) no celular: pedido vira "Pago", estoque baixa na loja certa, push chega.
      Depois cancelar e estornar no Mercado Pago.
- [ ] CEP fora da área → pedido de liberação; retirada na loja.
- [ ] Notificações nos celulares da equipe (painel → Mais → Notificações → Enviar teste).
- [ ] `/lojas` e a página de cada loja: dados certos e **alfinete no mapa**.
- [ ] Login com e-mail e com Google; "esqueci a senha" chegando.
- [ ] Política de privacidade e termos (LGPD): o site coleta CPF, nascimento e endereço.
- [ ] Plano do Supabase com backup e plano da Vercel conferidos.

---

## 11. Depois do go-live: rotina com dois ambientes

- **Desenvolver e testar sempre no desenvolvimento** (`.env.local` apontando para `bhmorbmeiedtaltiabyy`).
- **Mudança com migration nova**, nesta ordem:
  1. aplicar no desenvolvimento (`npx supabase db push`, link em `bhmorbmeiedtaltiabyy`) e testar;
  2. na hora de publicar: `npx supabase link --project-ref REF_PROD` → `npx supabase db push --dry-run` (só a nova) →
     `npx supabase db push` → **voltar o link** para o desenvolvimento;
  3. só então fazer o merge na `main` (a Vercel da loja publica o código já encontrando o banco pronto).
- `npm run db:types` sempre a partir do desenvolvimento (a estrutura dos dois bancos é a mesma).
- Segredo novo (Edge Function ou Vault) entra nos dois ambientes e no cofre; e neste documento.

---

## Onde fica cada segredo

| Segredo | Onde é usado | Guardar no cofre |
|---|---|---|
| Senha do banco | `supabase link` / `db push` | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel | ✅ |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_RECONCILE_SECRET` | Edge Functions (`supabase secrets`) | ✅ |
| `mp_reconcile_secret`, `push_dispatch_secret`, `project_url`, `site_url` | Vault do Supabase | ✅ (os dois primeiros) |
| `VAPID_PRIVATE_KEY`, `PUSH_DISPATCH_SECRET` | Vercel | ✅ |
| ID e segredo do cliente Google | Supabase → Providers → Google | ✅ |
| Chave do serviço de e-mail (SMTP) | Supabase → Authentication → SMTP | ✅ |
