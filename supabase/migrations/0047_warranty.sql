-- 0047: garantia por produto + garantia padrão da loja (ROADMAP F1, decidido em 22/11/2026).
--
-- Antes, a página de todo produto dizia "12 meses de garantia" fixo no código. Agora:
--   - store_settings.default_warranty: garantia padrão da loja (Painel → Configurações), começa com "12 meses"
--     (o mesmo que o site já prometia: nada muda para o cliente até a loja decidir);
--   - products.warranty: garantia própria do produto (opcional; vazio = usa o padrão da loja).
-- Texto livre e curto, ex.: "12 meses no motor e na controladora, 6 meses na bateria".

alter table products
  add column if not exists warranty text
  check (warranty is null or char_length(warranty) between 1 and 200);

alter table store_settings
  add column if not exists default_warranty text not null default '12 meses'
  check (char_length(default_warranty) between 1 and 200);
