-- 0070: FORMA DE PAGAMENTO DA VENDA E DADOS DO RECIBO (07/12/2026; modelo de recibo enviado pela loja).
--
-- - orders.paid_with / paid_installments: como a venda fora do site foi paga (balcão, WhatsApp, "combinar com o
--   vendedor"). Não mexe em payment_method (Mercado Pago). solar_quotes ganha os mesmos campos (orçamento Fechado).
-- - stores.legal_name (razão social) e state_reg (inscrição estadual): cabeçalho do recibo. A loja de Presidente
--   Venceslau recebe os dados do recibo modelo (só onde estiver vazio).

alter table orders add column if not exists paid_with text;
alter table orders add column if not exists paid_installments int;
alter table orders drop constraint if exists orders_paid_with_ck;
alter table orders add constraint orders_paid_with_ck check (paid_with is null or paid_with in ('pix', 'dinheiro', 'cartao_debito', 'cartao_credito', 'cartao_parcelado', 'boleto', 'boleto_parcelado', 'financiamento', 'transferencia'));
alter table orders drop constraint if exists orders_paid_installments_ck;
alter table orders add constraint orders_paid_installments_ck check (paid_installments is null or paid_installments between 1 and 48);

alter table solar_quotes add column if not exists paid_with text;
alter table solar_quotes add column if not exists paid_installments int;
alter table solar_quotes drop constraint if exists solar_quotes_paid_with_ck;
alter table solar_quotes add constraint solar_quotes_paid_with_ck check (paid_with is null or paid_with in ('pix', 'dinheiro', 'cartao_debito', 'cartao_credito', 'cartao_parcelado', 'boleto', 'boleto_parcelado', 'financiamento', 'transferencia'));
alter table solar_quotes drop constraint if exists solar_quotes_paid_installments_ck;
alter table solar_quotes add constraint solar_quotes_paid_installments_ck check (paid_installments is null or paid_installments between 1 and 48);

alter table stores add column if not exists legal_name text;
alter table stores add column if not exists state_reg text;
update stores
   set legal_name = coalesce(legal_name, 'Intellsolar Motors'),
       state_reg = coalesce(state_reg, '563111602119'),
       cnpj = coalesce(cnpj, '57487049000138'),
       phone = coalesce(phone, '1832713477')
 where city ilike 'Presidente Venceslau%';
