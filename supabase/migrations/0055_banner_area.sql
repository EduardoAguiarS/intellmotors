-- 0055: banners por área do site (ROADMAP A2): 'mobilidade' (como hoje), 'solar' ou 'todas' (as duas homes).
alter table public.banners add column if not exists area text not null default 'mobilidade';
alter table public.banners drop constraint if exists banners_area_ck;
alter table public.banners add constraint banners_area_ck check (area in ('mobilidade', 'solar', 'todas'));
comment on column public.banners.area is 'Em qual home o banner aparece: mobilidade (padrão), solar ou todas.';
