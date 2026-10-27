import webpush from "web-push";

/*
 * Envio de push (Web Push) para os aparelhos da equipe. Só no servidor.
 * Chaves VAPID: identificam a loja para os serviços de push (Google, Apple, Mozilla).
 *   NEXT_PUBLIC_VAPID_PUBLIC_KEY  pública (vai para o navegador, na hora de ativar)
 *   VAPID_PRIVATE_KEY             privada (só aqui)
 *   VAPID_SUBJECT                 contato da loja, ex.: mailto:contato@seudominio.com.br
 * Gerar uma vez: npx web-push generate-vapid-keys
 */

export type PushPayload = { title: string; body?: string | null; url?: string; tag?: string };
export type StoredSubscription = { endpoint: string; p256dh: string; auth: string };

let configured = false;
export function pushConfigured() {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:contato@intellmotors.com.br", pub, priv);
  configured = true;
  return true;
}

/**
 * Envia para um aparelho. Resultado:
 *   "ok"    entregue ao serviço de push
 *   "gone"  aparelho não existe mais (desinstalou, trocou de navegador): apagar a inscrição
 *   "error" falha temporária
 */
export async function sendPush(sub: StoredSubscription, payload: PushPayload): Promise<"ok" | "gone" | "error"> {
  if (!pushConfigured()) return "error";
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 24, urgency: "high" }
    );
    return "ok";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("push falhou", status, (e as Error).message);
    return "error";
  }
}
