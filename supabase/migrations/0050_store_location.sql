-- Posição de cada loja no mapa (ROADMAP A3b, 23/11): "Usar minha localização" sugere a loja mais perto
-- (a conta é feita no aparelho do cliente; a localização dele não vai para o servidor) e o mapa da página
-- da loja usa o ponto exato. Preenchida à mão em Painel → Lojas (colada do Google Maps). Opcional.
alter table public.stores
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

alter table public.stores drop constraint if exists stores_latlng_ck;
alter table public.stores add constraint stores_latlng_ck check (
  (latitude is null) = (longitude is null)
  and (latitude is null or (latitude between -90 and 90 and longitude between -180 and 180))
);

comment on column public.stores.latitude is 'Latitude da loja (Painel → Lojas, colada do Google Maps). Opcional.';
comment on column public.stores.longitude is 'Longitude da loja (Painel → Lojas, colada do Google Maps). Opcional.';
