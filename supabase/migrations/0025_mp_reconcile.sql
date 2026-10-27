-- 0025: reconciliação do Mercado Pago (plano B do webhook).
--
-- A cada 5 min o banco chama a Edge Function mp-reconcile, que pergunta ao Mercado Pago
-- como está cada pagamento pendente e confirma o pedido se já foi pago.
-- Só chama quando existe pagamento pendente: sem Pix/cartão em aberto, não gasta nada.
--
-- CONFIGURAÇÃO (uma vez por ambiente, no SQL Editor do Supabase), senão o job fica parado sem erro:
--   select vault.create_secret('https://SEU_REF.supabase.co', 'project_url');
--   select vault.create_secret('MESMO_VALOR_DO_MP_RECONCILE_SECRET', 'mp_reconcile_secret');
-- e nos segredos das Edge Functions:
--   npx supabase secrets set MP_RECONCILE_SECRET=MESMO_VALOR
-- Detalhes em docs/DOCUMENTACAO.md (seção "Verificação automática de pagamentos").

create extension if not exists pg_net;

create or replace function run_mp_reconcile() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_url text;
  v_secret text;
  v_request bigint;
begin
  -- nada pendente com o Mercado Pago: não chama a função
  if not exists (
    select 1 from payments
    where status = 'pending' and provider_payment_id is not null and created_at > now() - interval '3 days'
  ) then
    return null;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'mp_reconcile_secret';
  if v_url is null or v_secret is null then
    raise notice 'mp-reconcile: cadastre project_url e mp_reconcile_secret no Vault (ver docs/DOCUMENTACAO.md)';
    return null;
  end if;

  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/mp-reconcile',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-reconcile-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  ) into v_request;
  return v_request;
end $$;

revoke execute on function run_mp_reconcile() from public, anon, authenticated;

-- cron.schedule com o mesmo nome substitui o agendamento anterior (pode rodar de novo sem duplicar)
select cron.schedule('mp-reconcile', '*/5 * * * *', $$select run_mp_reconcile()$$);
