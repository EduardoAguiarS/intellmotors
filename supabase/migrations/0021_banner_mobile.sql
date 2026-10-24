-- 0021: banner com imagem própria para celular (opcional).
-- Banner largo (1600×600) fica pequeno no celular; a versão de celular pode ser vertical ou quadrada.
alter table banners add column if not exists mobile_image_path text;
