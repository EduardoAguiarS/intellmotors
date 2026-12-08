-- 0072: ANEXOS DA VENDA (pedido de 05/12/2026; ROADMAP P0 item 2).
--
-- Foto, PDF ou Word ligado a um pedido (venda) ou a um orçamento solar: recibo de papel, comprovante de pagamento,
-- contrato, assinatura do cliente, nota fiscal ou outro. Arquivos no bucket privado sale-files (só o servidor grava e
-- gera links temporários). Quem lê: a equipe que enxerga a venda (as regras de loja e de sigilo de orders e
-- solar_quotes valem aqui também, pelo exists).

insert into storage.buckets (id, name, public, file_size_limit)
values ('sale-files', 'sale-files', false, 10485760)
on conflict (id) do nothing;

create table if not exists sale_attachments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  quote_id uuid references solar_quotes(id) on delete cascade,
  kind text not null check (kind in ('recibo', 'comprovante', 'contrato', 'assinatura', 'nota', 'outro')),
  path text not null,
  name text not null,
  mime text not null,
  size_bytes int not null check (size_bytes > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint sale_attachments_one_target check ((order_id is null) <> (quote_id is null))
);
create index if not exists sale_attachments_order_idx on sale_attachments (order_id, created_at);
create index if not exists sale_attachments_quote_idx on sale_attachments (quote_id, created_at);
comment on table sale_attachments is 'Anexos da venda (recibo, comprovante, contrato, assinatura, nota, outro) de um pedido ou orçamento solar.';

alter table sale_attachments enable row level security;
drop policy if exists sale_attachments_read on sale_attachments;
create policy sale_attachments_read on sale_attachments for select
  using (
    is_staff() and (
      (order_id is not null and exists (select 1 from orders o where o.id = order_id))
      or (quote_id is not null and exists (select 1 from solar_quotes q where q.id = quote_id))
    )
  );
revoke all on sale_attachments from anon;
grant select on sale_attachments to authenticated;
grant select, insert, update, delete on sale_attachments to service_role;
