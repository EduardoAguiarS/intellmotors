-- 0071: COMPROVANTE DIGITAL (07/12/2026). Cada venda (pedido pago e orçamento solar Fechado) ganha um código secreto
-- (receipt_token). O QR code do recibo de papel e o link do WhatsApp abrem /comprovante/{código}, sem login.
-- O código é aleatório (uuid) e não dá para adivinhar; na versão do cliente o CPF aparece mascarado.

alter table orders add column if not exists receipt_token uuid not null default gen_random_uuid();
create unique index if not exists orders_receipt_token_idx on orders (receipt_token);
alter table solar_quotes add column if not exists receipt_token uuid not null default gen_random_uuid();
create unique index if not exists solar_quotes_receipt_token_idx on solar_quotes (receipt_token);
