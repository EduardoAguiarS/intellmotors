-- 0053: orçamento solar · lead cadastrado pela equipe e exclusão de conta (ROADMAP B1, LGPD).
-- - source: 'site' (formulário) ou 'painel' (o vendedor cadastrou: cliente que chegou direto pelo WhatsApp).
-- - anonymized_at: a conta do cliente foi excluída; o lead fica como histórico, sem contato e sem a conta de luz.
-- - WhatsApp pode ficar vazio (só no lead anonimizado; o servidor exige nos outros casos).
-- - "Foto OU consumo/valor" continua obrigatório para pedidos do SITE.
alter table solar_quotes add column if not exists source text not null default 'site';
alter table solar_quotes drop constraint if exists solar_quotes_source_ck;
alter table solar_quotes add constraint solar_quotes_source_ck check (source in ('site', 'painel'));
alter table solar_quotes add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table solar_quotes add column if not exists anonymized_at timestamptz;
alter table solar_quotes alter column whatsapp drop not null;
alter table solar_quotes drop constraint if exists solar_quotes_whatsapp_ck;
alter table solar_quotes add constraint solar_quotes_whatsapp_ck check (whatsapp is not null or anonymized_at is not null);

alter table solar_quotes drop constraint if exists solar_quotes_bill_ck;
alter table solar_quotes add constraint solar_quotes_bill_ck check (
  source = 'painel' or anonymized_at is not null
  or bill_path is not null or bill_kwh is not null or bill_value_cents is not null
);
