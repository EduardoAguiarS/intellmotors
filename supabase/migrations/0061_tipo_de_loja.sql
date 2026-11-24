-- 0061: TIPO DE LOJA (pedido de 24/11/2026: "uma cidade pode ter loja apenas de um tipo").
--
-- stores.segment diz o que a loja atende: 'ambos' (padrão, como hoje), 'mobilidade' ou 'solar'.
-- No site, a escolha de loja ("Sua loja") só mostra as lojas que atendem a área que a pessoa está vendo
-- (lib/stores.ts storesForArea). A loja principal atende sempre as duas: é a loja de quem ainda não escolheu.
-- Só ADICIONA uma coluna: toda loja existente continua atendendo as duas áreas.

alter table stores add column if not exists segment text not null default 'ambos';
alter table stores drop constraint if exists stores_segment_ck;
alter table stores add constraint stores_segment_ck check (segment in ('ambos', 'mobilidade', 'solar'));
alter table stores drop constraint if exists stores_default_segment;
alter table stores add constraint stores_default_segment check (not is_default or segment = 'ambos');
comment on column stores.segment is 'O que a loja atende: ambos (padrão), mobilidade ou solar. A principal é sempre ambos.';
