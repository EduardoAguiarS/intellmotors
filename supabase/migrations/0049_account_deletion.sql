-- 0049: exclusão de conta pelo próprio cliente (LGPD · ROADMAP F1, decidido em 22/11/2026).
--
-- A conta NÃO é apagada de verdade: pedidos, pagamentos e cupons usados ficam guardados pelo prazo fiscal e estão
-- ligados ao cliente. A exclusão (src/lib/account-deletion.ts) apaga carrinho, avise-me, newsletter, notificações,
-- aparelhos com push e liberações pendentes; tira nome e contato dos chamados (que ficam como histórico de garantia);
-- limpa o cadastro; e desativa o login (sem e-mail, exclusão suave do Auth). deleted_at marca a conta excluída.

alter table profiles add column if not exists deleted_at timestamptz;
