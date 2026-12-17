-- 0081: avise-me também quando o PRODUTO inteiro é reativado.
--
-- Por quê: até aqui o aviso saía quando o estoque de uma loja voltava (0044) ou quando uma VARIAÇÃO era reativada.
-- Se o produto todo estava desativado (fora do site) e a loja o reativava, notify_stock_alerts nada fazia no momento
-- da mudança de estoque (produto inativo é ignorado) e, depois, ninguém avisava: o cliente só seria avisado na
-- próxima mudança de estoque daquela variação.
-- Agora: produto passou de inativo para ativo → para cada variação ativa, avisa quem espera nas lojas que têm saldo.
-- Mesma regra e mesmo texto do aviso de sempre (notify_stock_alerts). Erro aqui nunca impede reativar o produto.

create or replace function notify_stock_back_product() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  begin
    if old.active is false and new.active is not false then
      for r in
        select s.variant_id, s.store_id
        from product_variants v
        join store_stock s on s.variant_id = v.id and s.stock - s.reserved > 0
        where v.product_id = new.id and v.active is not false
      loop
        perform notify_stock_alerts(r.variant_id, r.store_id);
      end loop;
    end if;
  exception when others then
    raise warning 'avise-me (produto reativado): %', sqlerrm;
  end;
  return new;
end $$;

revoke execute on function notify_stock_back_product() from public, anon, authenticated;

drop trigger if exists product_notify_stock_back on products;
create trigger product_notify_stock_back after update of active on products
  for each row execute function notify_stock_back_product();
