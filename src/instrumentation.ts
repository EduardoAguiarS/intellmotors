/**
 * Roda uma vez quando o servidor sobe (antes de qualquer página).
 *
 * A Vercel roda em UTC, então "23:53" aparecia para um pedido feito às 20:53.
 * Definindo o fuso aqui, toda data formatada no servidor (toLocaleString, toLocaleDateString,
 * agrupamento por dia no painel etc.) passa a usar o horário de Brasília.
 * (A variável TZ não pode ser configurada no painel da Vercel; por isso é feita no código.)
 */
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    process.env.TZ = "America/Sao_Paulo";
  }
}
