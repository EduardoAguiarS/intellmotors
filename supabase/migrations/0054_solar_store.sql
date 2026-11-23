-- 0054: LOJA SOLAR (ROADMAP A2/B2, decidido em 23/11/2026).
-- - categories.area: em qual área do site a categoria aparece ('mobilidade' = como hoje; 'solar' = kits e energia solar).
-- - products.quote_only: "só orçamento" (sem sacola; o botão abre o pedido de orçamento com o produto escolhido).
--   Kits solares são vendidos SEMPRE pelo WhatsApp com o vendedor.
-- - stores.whatsapp_solar: WhatsApp da área de energia solar da loja (vazio = usa stores.whatsapp).
-- - solar_quotes.product_id: o kit que o cliente escolheu ao pedir o orçamento (opcional).
alter table public.categories add column if not exists area text not null default 'mobilidade';
alter table public.categories drop constraint if exists categories_area_ck;
alter table public.categories add constraint categories_area_ck check (area in ('mobilidade', 'solar'));

alter table public.products add column if not exists quote_only boolean not null default false;

alter table public.stores add column if not exists whatsapp_solar text;
alter table public.stores drop constraint if exists stores_whatsapp_solar_ck;
alter table public.stores add constraint stores_whatsapp_solar_ck check (whatsapp_solar is null or whatsapp_solar ~ '^55[0-9]{10,11}$');

alter table public.solar_quotes add column if not exists product_id uuid references public.products(id) on delete set null;

comment on column public.categories.area is 'Área do site: mobilidade (padrão) ou solar.';
comment on column public.products.quote_only is 'Só orçamento: sem sacola; vende pelo WhatsApp (kits solares).';
comment on column public.stores.whatsapp_solar is 'WhatsApp da área de energia solar (vazio = WhatsApp da loja).';
