-- 0052: avisos da equipe aceitam o tipo "solar" (orçamento de energia solar, 0051).
-- A tabela staff_notifications (0028) só aceitava orders, support, inventory e releases: o aviso do pedido de
-- orçamento era recusado (sem travar o pedido; ficava só um alerta interno). Achado pelo teste tests/db/solar.test.ts.
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.staff_notifications'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%topic%'
  loop
    execute format('alter table public.staff_notifications drop constraint %I', c);
  end loop;
end $$;

alter table public.staff_notifications
  add constraint staff_notifications_topic_check
  check (topic in ('orders', 'support', 'inventory', 'releases', 'solar'));
