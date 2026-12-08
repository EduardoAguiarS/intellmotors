-- 0074: NOTA FISCAL REGISTRADA (08/12/2026). A emissão pelo sistema fica para depois do go-live; agora:
-- - entrada de estoque: número da NF da compra e a foto/PDF da nota (arquivo privado no bucket sale-files);
-- - venda (pedido e orçamento solar): número da NF emitida pelo escritório, que sai no recibo.

alter table inventory_movements add column if not exists invoice_number text;
alter table inventory_movements add column if not exists invoice_path text;
alter table inventory_movements add column if not exists invoice_name text;
alter table inventory_movements add column if not exists invoice_mime text;
alter table orders add column if not exists invoice_number text;
alter table solar_quotes add column if not exists invoice_number text;
