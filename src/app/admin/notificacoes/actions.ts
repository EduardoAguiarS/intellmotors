"use server";

import { revalidatePath } from "next/cache";
import { getStaff } from "@/lib/auth";
import { isPushTopic } from "@/lib/push-topics";
import { pushConfigured, sendPush } from "@/lib/push";
import { createServiceClient } from "@/lib/supabase/server";

/*
 * Notificações da equipe: inscrever/desinscrever este aparelho, escolher os tipos, mandar teste.
 * Cada ação confere se quem pede é da equipe; a gravação usa a chave de serviço.
 */

type SubJSON = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

export async function saveSubscription(sub: SubJSON, userAgent: string): Promise<{ ok: boolean; error?: string }> {
  const me = await getStaff();
  if (!me) return { ok: false, error: "Entre com a conta da equipe." };
  if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return { ok: false, error: "Inscrição inválida." };
  // o mesmo aparelho pode trocar de pessoa (sair e entrar com outra conta): o endpoint passa a ser dela
  const { error } = await createServiceClient()
    .from("push_subscriptions")
    .upsert(
      { user_id: me.user_id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, user_agent: userAgent.slice(0, 300) },
      { onConflict: "endpoint" }
    );
  if (error) return { ok: false, error: "Não foi possível salvar. Tente de novo." };
  revalidatePath("/admin/notificacoes");
  return { ok: true };
}

/**
 * Liga este aparelho à conta de quem está logado agora (chamado em toda tela do painel, uma vez por sessão).
 * Sem isso, quem entrava com outra conta no mesmo aparelho continuava recebendo os avisos da conta anterior.
 * Só grava se o dono mudou; não recarrega a tela.
 */
export async function claimSubscription(sub: SubJSON, userAgent: string): Promise<void> {
  const me = await getStaff();
  if (!me || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return;
  const db = createServiceClient();
  const { data: row } = await db.from("push_subscriptions").select("user_id").eq("endpoint", sub.endpoint).maybeSingle();
  if (row?.user_id === me.user_id) return;
  await db
    .from("push_subscriptions")
    .upsert(
      { user_id: me.user_id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, user_agent: userAgent.slice(0, 300) },
      { onConflict: "endpoint" }
    );
}

export async function removeSubscription(endpoint: string) {
  const me = await getStaff();
  if (!me) return;
  await createServiceClient().from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", me.user_id);
  revalidatePath("/admin/notificacoes");
}

export async function setTopicMuted(topic: string, muted: boolean) {
  const me = await getStaff();
  if (!me || !isPushTopic(topic)) return;
  const db = createServiceClient();
  const { data } = await db.from("staff_users").select("push_muted").eq("user_id", me.user_id).maybeSingle();
  const cur = new Set(data?.push_muted ?? []);
  if (muted) cur.add(topic);
  else cur.delete(topic);
  await db.from("staff_users").update({ push_muted: [...cur] }).eq("user_id", me.user_id);
  revalidatePath("/admin/notificacoes");
}

/** Manda um aviso de teste para todos os aparelhos da pessoa. */
export async function sendTest(): Promise<{ ok: boolean; message: string }> {
  const me = await getStaff();
  if (!me) return { ok: false, message: "Entre com a conta da equipe." };
  if (!pushConfigured()) return { ok: false, message: "As chaves de notificação ainda não foram configuradas no servidor (ver documentação)." };
  const db = createServiceClient();
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", me.user_id);
  if (!subs?.length) return { ok: false, message: "Nenhum aparelho ativado ainda." };

  const results = await Promise.all(
    subs.map((s) =>
      sendPush(s, { title: "🔔 Teste do Painel Intell", body: `Tudo certo, ${me.display_name ?? "equipe"}! As notificações estão chegando.`, url: "/admin/notificacoes", tag: "teste" })
    )
  );
  const gone = subs.filter((_, i) => results[i] === "gone").map((s) => s.id);
  if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
  const ok = results.filter((r) => r === "ok").length;
  return ok
    ? { ok: true, message: `Enviado para ${ok} aparelho(s). Deve chegar em alguns segundos.` }
    : { ok: false, message: "Não foi possível enviar. Desative e ative de novo neste aparelho." };
}
