// pagamento-status: botão "Testar conexão" em Painel → Configurações → Pagamentos.
//
// Diz se as chaves do gateway estão configuradas nesta instalação e se a conta responde. Nunca devolve o valor de
// nenhuma chave: só "tem / não tem" e o apelido da conta no Mercado Pago (para conferir se é a conta certa).
// Quem pode chamar: operador logado com permissão settings:write (conferida aqui dentro).
//
// Segundo gateway (ex.: Asaas): acrescentar uma função check<Nome>() que devolve o mesmo formato (GatewayStatus)
// e incluí-la em CHECKS.
//
// Publicar com: npx supabase functions deploy pagamento-status
import { createClient } from "npm:@supabase/supabase-js@2";
import { cors, json, mpFetch } from "../_shared/mp.ts";

type Connection = "ok" | "no_token" | "invalid_token" | "unreachable";

export type GatewayStatus = {
  /** chave secreta (Access Token / API key) presente nos segredos do Supabase */
  token: boolean;
  /** segredo do aviso automático (webhook) presente */
  webhook: boolean;
  /** segredo da verificação agendada presente */
  reconcile: boolean;
  /** modo de teste ligado (pagamentos de mentira) */
  test_mode: boolean;
  connection: Connection;
  /** apelido da conta no gateway, para conferir se é a conta da loja */
  account: string | null;
};

async function checkMercadoPago(): Promise<GatewayStatus> {
  const base = {
    token: !!Deno.env.get("MP_ACCESS_TOKEN"),
    webhook: !!Deno.env.get("MP_WEBHOOK_SECRET"),
    reconcile: !!Deno.env.get("MP_RECONCILE_SECRET"),
    test_mode: Deno.env.get("MP_TEST_MODE") === "true",
  };
  if (!base.token) return { ...base, connection: "no_token", account: null };
  try {
    const r = await mpFetch("/users/me");
    if (r.status === 401 || r.status === 403) return { ...base, connection: "invalid_token", account: null };
    if (!r.ok) return { ...base, connection: "unreachable", account: null };
    const me = (await r.json().catch(() => null)) as { nickname?: string } | null;
    return { ...base, connection: "ok", account: me?.nickname ?? null };
  } catch {
    return { ...base, connection: "unreachable", account: null };
  }
}

const CHECKS: Record<string, () => Promise<GatewayStatus>> = {
  mercadopago: checkMercadoPago,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "unauthorized" }, 401);
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: auth } = await userClient.auth.getUser();
  if (!auth?.user) return json({ error: "unauthorized" }, 401);
  const { data: allowed } = await userClient.rpc("has_permission", { p_module: "settings", p_action: "write" });
  if (allowed !== true) return json({ error: "forbidden" }, 403);

  const body = (await req.json().catch(() => ({}))) as { gateway?: string };
  const gateway = body.gateway ?? "mercadopago";
  const check = CHECKS[gateway];
  if (!check) return json({ error: "unknown_gateway" }, 400);
  return json({ gateway, ...(await check()) });
});
