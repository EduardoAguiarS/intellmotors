-- 1) Vídeo do produto (um por produto, vertical, no bucket `products`, pasta do produto).
alter table products add column if not exists video_path text;

-- 2) Janela ao abrir o site (formato story/reels): uma linha só, editada em Home e destaques.
create table if not exists home_popup (
  id int primary key default 1 check (id = 1),
  active boolean not null default false,
  media_path text,                                   -- bucket `banners`, pasta popup/
  media_type text check (media_type in ('image', 'video')),
  cta_text text check (cta_text is null or char_length(cta_text) <= 40),
  cta_link text,
  allow_reply boolean not null default true,         -- caixa "responder" e reações (vão para o WhatsApp)
  updated_at timestamptz not null default now(),     -- muda a cada salvar: a janela volta a aparecer
  updated_by uuid references auth.users(id)
);
insert into home_popup (id) values (1) on conflict (id) do nothing;

alter table home_popup enable row level security;
drop policy if exists popup_public on home_popup;
drop policy if exists popup_staff on home_popup;
create policy popup_public on home_popup for select using (true);
create policy popup_staff on home_popup for update
  using (has_permission('content', 'write')) with check (has_permission('content', 'write'));
