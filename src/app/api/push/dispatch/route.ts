import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { pushConfigured, sendPush } from "@/lib/push";

/*
 * Envia os avisos pendentes (staff_notifications) por push.
 * Quem chama: o banco (pg_net), logo depois de gravar um aviso, e a rotina de 1 em 1 minuto.
 * Autorização: header x-push-secret = PUSH_DISPATCH_SECRET (o mesmo valor guardado no Vault do Supabase).
 *
 * Quem recebe cada aviso: equipe ativa cujo cargo vê a área (superadmin vê tudo),
 * que trabalha na loja do aviso (multiloja, 0041: "todas as lojas" ou a loja marcada; aviso sem loja = da rede)
 * e que não silenciou aquele tipo (staff_users.push_muted).
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Notice = { id: number; topic: string; title: string; body: string | null; url: string; store_id: string | null; user_ids?: string[] | null };
type StaffRow = {
  user_id: string;
  all_stores: boolean;
  push_muted: string[] | null;
  role: { is_superadmin: boolean; role_permissions: { module: string; action: string }[] } | null;
};
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

function authorized(req: Request) {
  const secret = process.env.PUSH_DISPATCH_SECRET;
  const sent = req.headers.get("x-push-secret");
  if (!secret || !sent || secret.length !== sent.length) return false;
  return timingSafeEqual(Buffer.from(secret), Buffer.from(sent));
}

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!pushConfigured()) return Response.json({ error: "vapid_not_configured" }, { status: 500 });

  // cliente sem tipos: usa função e colunas novas sem depender de regenerar database.types.ts
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // pega os pendentes de forma atômica (dois envios simultâneos nunca repetem um aviso)
  const { data: claimed, error } = await db.rpc("claim_staff_notifications", { p_limit: 50 });
  if (error) {
    console.error("claim_staff_notifications", error);
    return Response.json({ error: "db_error" }, { status: 500 });
  }
  const notices = (claimed ?? []) as Notice[];
  if (!notices.length) return Response.json({ ok: true, notices: 0, sent: 0 });

  const [{ data: staffRows }, { data: subRows }, { data: accessRows }] = await Promise.all([
    db.from("staff_users").select("user_id, all_stores, push_muted, role:roles(is_superadmin, role_permissions(module, action))").eq("active", true),
    db.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth"),
    db.from("staff_store_access").select("user_id, store_id"),
  ]);
  const staff = (staffRows ?? []) as unknown as StaffRow[];
  const subs = (subRows ?? []) as Sub[];
  const access = new Set(((accessRows ?? []) as { user_id: string; store_id: string }[]).map((a) => `${a.user_id}:${a.store_id}`));

  const canSee = (s: StaffRow, topic: string) =>
    !!s.role && (s.role.is_superadmin || s.role.role_permissions.some((p) => p.module === topic && p.action === "read"));
  // mesma regra do can_store do banco: superadmin e "todas as lojas" recebem de todas; os demais, só das lojas deles
  const inStore = (s: StaffRow, storeId: string | null) =>
    !storeId || !!s.role?.is_superadmin || s.all_stores || access.has(`${s.user_id}:${storeId}`);

  let sent = 0;
  const gone = new Set<string>();
  const okIds = new Set<string>();

  for (const n of notices) {
    const users = new Set(
      staff
        // aviso para pessoas (agenda, 0057): só elas; senão, todos da área na loja
        .filter((s) => (n.user_ids?.length ? n.user_ids.includes(s.user_id) : canSee(s, n.topic) && inStore(s, n.store_id)) && !(s.push_muted ?? []).includes(n.topic))
        .map((s) => s.user_id)
    );
    const targets = subs.filter((s) => users.has(s.user_id) && !gone.has(s.id));
    const results = await Promise.all(
      targets.map(async (s) => ({ s, r: await sendPush(s, { title: n.title, body: n.body, url: n.url, tag: `n${n.id}` }) }))
    );
    for (const { s, r } of results) {
      if (r === "ok") {
        sent++;
        okIds.add(s.id);
      } else if (r === "gone") gone.add(s.id);
    }
  }

  // limpa aparelhos que não existem mais e marca os que funcionaram
  if (gone.size) await db.from("push_subscriptions").delete().in("id", [...gone]);
  if (okIds.size) await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).in("id", [...okIds]);

  return Response.json({ ok: true, notices: notices.length, sent, removed: gone.size });
}
