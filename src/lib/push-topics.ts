/**
 * Tipos de notificação da equipe. Arquivo puro (servidor e navegador).
 * O id é a mesma área de permissão do painel: só recebe quem pode ver aquela área.
 * Os avisos são criados pelo banco (migration 0028_staff_push.sql).
 */
export const PUSH_TOPICS = [
  { id: "orders", label: "Pedidos", icon: "📦", hint: "Pedido pago, pedido para combinar pagamento, pagamento que precisa de atenção." },
  { id: "support", label: "Suporte", icon: "🛠️", hint: "Chamado novo e cliente respondeu." },
  { id: "inventory", label: "Estoque", icon: "📉", hint: "Produto esgotou ou chegou no estoque mínimo." },
  { id: "releases", label: "Liberação de vendas", icon: "📍", hint: "Cliente fora da área pediu entrega." },
  { id: "solar", label: "Energia solar", icon: "☀️", hint: "Pedido de orçamento de energia solar novo." },
  { id: "agenda", label: "Agenda", icon: "📅", hint: "Compromissos em que você foi escalado e lembrete da véspera." },
] as const;

export type PushTopic = (typeof PUSH_TOPICS)[number]["id"];

export const isPushTopic = (t: string): t is PushTopic => PUSH_TOPICS.some((x) => x.id === t);
