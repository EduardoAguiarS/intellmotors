-- "Escolha do Binho": selo de recomendação do dono da loja no produto,
-- com uma frase dele na primeira pessoa (aparece na página do produto).

alter table products
  add column if not exists binho_pick boolean not null default false,
  add column if not exists binho_note text;

alter table products drop constraint if exists products_binho_note_len;
alter table products add constraint products_binho_note_len
  check (binho_note is null or char_length(binho_note) <= 280);

-- vitrine "O Binho recomenda" na home busca só os marcados
create index if not exists products_binho_pick_idx on products (binho_pick) where binho_pick;
