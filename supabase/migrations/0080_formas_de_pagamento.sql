-- 0080: formas de pagamento do site (Painel → Configurações → Pagamentos).
--
-- Por quê: a loja vai entrar no ar antes de a conta do Mercado Pago ser aprovada. Até agora o checkout sempre
-- oferecia Pix e cartão online, sem chave para desligar. Aqui:
--   * store_settings.payment_gateway: qual empresa processa o pagamento online. Hoje só 'mercadopago';
--     um segundo (ex.: Asaas) entra ampliando o check e ganhando seu adaptador nas Edge Functions.
--   * online_pix_enabled / online_card_enabled: liga e desliga Pix e cartão online. Começam DESLIGADOS:
--     banco novo (produção) nasce sem pagamento online até alguém ligar depois de testar a conexão.
--     "Combinar com o vendedor" continua sempre disponível.
--   * Trava no banco: pedido do site (channel 'site') com Pix/cartão online desligado é recusado com
--     'payment_unavailable'. Fica num gatilho de orders para não reescrever create_order; venda manual
--     (channel 'manual', sempre seller_direct) não passa por aqui.

alter table store_settings
  add column if not exists payment_gateway text not null default 'mercadopago'
    check (payment_gateway in ('mercadopago')),
  add column if not exists online_pix_enabled boolean not null default false,
  add column if not exists online_card_enabled boolean not null default false;

create or replace function payment_method_enabled(p payment_method)
returns boolean language sql stable security definer set search_path = public as $$
  select case p
    when 'seller_direct' then true
    when 'mercadopago_pix' then coalesce((select online_pix_enabled and payment_gateway = 'mercadopago' from store_settings where id = 1), false)
    when 'mercadopago_card' then coalesce((select online_card_enabled and payment_gateway = 'mercadopago' from store_settings where id = 1), false)
    else false
  end
$$;

revoke execute on function payment_method_enabled(payment_method) from public;
grant execute on function payment_method_enabled(payment_method) to anon, authenticated, service_role;

create or replace function guard_order_payment_method()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.channel = 'site' and new.payment_method is not null and not payment_method_enabled(new.payment_method) then
    raise exception 'payment_unavailable';
  end if;
  return new;
end $$;

drop trigger if exists orders_payment_method_enabled on orders;
create trigger orders_payment_method_enabled
  before insert on orders
  for each row execute function guard_order_payment_method();
