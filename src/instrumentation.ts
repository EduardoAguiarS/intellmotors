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

/**
 * Alerta de erros (08/12/2026): todo erro do servidor (página, ação do painel ou do checkout, rota) avisa os
 * Superadmins no celular e fica em Painel → Erros do site.
 */
export async function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routeType: string }
) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const e = err as { message?: string; digest?: string };
  const { reportAppError } = await import("@/lib/app-errors");
  await reportAppError(context.routeType, `${request.method} ${request.path}`, e?.message ?? String(err), e?.digest);
}
