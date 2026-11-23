import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/*
 * Exclusão de conta pelo próprio cliente (LGPD · 0049 · ROADMAP F1). Recebe um cliente com a chave de serviço.
 * APAGA: carrinho, avise-me, newsletter, notificações, aparelhos com push, liberações pendentes; dados do cadastro.
 * FICA (obrigação legal): pedidos, itens, pagamentos e cupons usados (com a cópia dos dados da compra), histórico de
 * aceites dos Termos; chamados ficam como histórico de garantia, SEM nome, e-mail e WhatsApp.
 * LOGIN: e-mail trocado por um endereço inválido e exclusão suave no Auth (não entra mais; o registro fica para os pedidos).
 */

type Db = SupabaseClient<Database>;

export const OPEN_ORDER_STATUSES = ["awaiting_payment", "paid", "preparing", "out_for_delivery", "ready_for_pickup"] as const;
export const DELETED_NAME = "Cliente excluído";

/** Pedidos em andamento: enquanto houver, a conta não pode ser excluída. */
export async function openOrders(db: Db, userId: string) {
  const { data } = await db.from("orders").select("number").eq("user_id", userId).in("status", [...OPEN_ORDER_STATUSES]);
  return data ?? [];
}

export async function anonymizeAccount(db: Db, userId: string) {
  const now = new Date().toISOString();
  const must = (passo: string, r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(`Exclusão de conta (${passo}): ${r.error.message}`);
  };

  // 1. o que é apagado
  must("carrinho", await db.from("carts").delete().eq("user_id", userId));
  must("avise-me", await db.from("stock_alerts").delete().eq("user_id", userId));
  must("newsletter", await db.from("newsletter_subscribers").delete().eq("user_id", userId));
  must("notificações", await db.from("notifications").delete().eq("user_id", userId));
  must("aparelhos com push", await db.from("push_subscriptions").delete().eq("user_id", userId));
  must("liberações pendentes", await db.from("sale_release_requests").delete().eq("user_id", userId).eq("status", "pending"));

  // 2. chamados ficam (histórico de garantia), sem dados de contato
  must("chamados", await db.from("support_tickets").update({ name: DELETED_NAME, email: null, whatsapp: null }).eq("user_id", userId));

  // 2b. orçamentos de energia solar ficam (histórico do lead), sem contato e sem a conta de luz (arquivo apagado)
  const { data: bills } = await db.from("solar_quotes").select("bill_path").eq("user_id", userId).not("bill_path", "is", null);
  const paths = (bills ?? []).map((b) => b.bill_path).filter((p): p is string => !!p);
  if (paths.length) {
    const r = await db.storage.from("solar-bills").remove(paths);
    if (r.error) throw new Error(`Exclusão de conta (contas de luz): ${r.error.message}`);
  }
  must(
    "orçamentos de energia solar",
    await db
      .from("solar_quotes")
      .update({ name: DELETED_NAME, whatsapp: null, email: null, cep: null, address: null, message: null, bill_path: null, anonymized_at: now })
      .eq("user_id", userId),
  );

  // 3. cadastro
  must(
    "cadastro",
    await db
      .from("profiles")
      .update({
        full_name: DELETED_NAME,
        cpf: null,
        birth_date: null,
        whatsapp: null,
        cep: null,
        street: null,
        number: null,
        complement: null,
        district: null,
        city: null,
        state: null,
        preferred_store_id: null,
        marketing_opt_in: false,
        marketing_opt_in_at: now,
        deleted_at: now,
      })
      .eq("id", userId),
  );

  // 4. login: sem e-mail e desativado (exclusão suave: o registro fica, os pedidos continuam válidos)
  const u = await db.auth.admin.updateUserById(userId, { email: `excluido-${userId}@excluido.invalid`, email_confirm: true, user_metadata: {} });
  if (u.error) throw new Error(`Exclusão de conta (login): ${u.error.message}`);
  const d = await db.auth.admin.deleteUser(userId, true);
  if (d.error) throw new Error(`Exclusão de conta (login): ${d.error.message}`);
}
