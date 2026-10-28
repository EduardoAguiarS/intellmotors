-- 0033: Segurança: a view product_availability passa a respeitar as regras de acesso (RLS) de quem consulta.
--
-- Alerta do Supabase "Security Definer View": no Postgres, uma view roda por padrão com o poder do DONO
-- (o banco), pulando as regras de acesso das tabelas por trás. Aqui o risco era baixo (só mostra
-- disponibilidade, que já é pública na loja), mas é uma porta desnecessária.
--
-- Com security_invoker, a view enxerga só o que a própria pessoa enxerga em product_variants.
-- A loja não muda: o site já lê product_variants direto, com as mesmas regras.
-- (Requer Postgres 15+, que é o do Supabase.)

alter view product_availability set (security_invoker = true);
