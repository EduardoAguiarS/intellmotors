-- 0082: gerenciador de menu do painel (Configurações → Menu do painel, só o Superadmin).
--
-- Por quê: a loja não usa todas as áreas do painel (ex.: cupons, liberação de vendas, agenda). Esconder o que não é
-- usado deixa o menu mais simples para os vendedores. Guarda as chaves "área:endereço" dos itens desligados
-- (ex.: 'mobilidade:/admin/cupons'); a lista dos itens fica no código (src/lib/admin-nav.ts).
-- Só esconde do painel: nenhum dado é apagado e o site não muda. Painel, Notificações, Configurações, Equipe e
-- Duas etapas nunca são desligados (conferido no código, para ninguém se trancar do lado de fora).
-- A coluna é de store_settings, que já tem RLS, carimbo de autoria e histórico de alterações (0040).

alter table store_settings
  add column if not exists hidden_menu text[] not null default '{}';

comment on column store_settings.hidden_menu is
  'Itens do menu do painel desligados pelo Superadmin, como "área:endereço" (ex.: mobilidade:/admin/cupons).';
