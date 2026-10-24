-- Selo "Escolha do Binho" configurável no painel (Configurações):
-- foto (no bucket público `banners`, pasta owner/), nome e Instagram do dono.

alter table store_settings
  add column if not exists owner_name text not null default 'Binho',
  add column if not exists owner_instagram text not null default 'binhosolarbombeiro',
  add column if not exists owner_photo_path text;

alter table store_settings drop constraint if exists store_settings_owner_photo_path_chk;
alter table store_settings add constraint store_settings_owner_photo_path_chk
  check (owner_photo_path is null or owner_photo_path ~ '^owner/[a-z0-9-]+\.[a-z0-9]+$');
