-- 0042: MULTILOJA · etapa 4a. Base para o site trabalhar com a loja do cliente.
--
-- 1) stores.online ("Vende pelo site"): a loja aparece para o cliente no site (seletor "Sua loja", estoque,
--    checkout). Separado de "ativa": uma loja nova pode ser preparada no painel (estoque, áreas, equipe)
--    antes de abrir no site. A loja principal vende sempre pelo site (ela é o padrão de quem ainda não escolheu).
--    Começa ligado só na principal: nada muda para o cliente até alguém ligar outra loja (etapa 4b).
-- 2) profiles.preferred_store_id: loja preferida do cliente logado (vale no celular e no computador).
--    Sem login, a escolha fica só no aparelho (cookie "loja").

alter table stores add column if not exists online boolean not null default false;
update stores set online = true where is_default and not online;

alter table stores drop constraint if exists stores_default_online;
alter table stores add constraint stores_default_online check (not is_default or (online and active));

comment on column stores.online is 'Vende pelo site: aparece para o cliente (Sua loja, estoque, checkout). A principal sempre vende.';

alter table profiles add column if not exists preferred_store_id uuid references stores(id) on delete set null;
comment on column profiles.preferred_store_id is 'Loja escolhida pelo cliente no site (multiloja, etapa 4).';
