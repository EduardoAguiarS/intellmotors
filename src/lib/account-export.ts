import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/* "Baixar meus dados" (LGPD art. 18 · ROADMAP F1): tudo o que está ligado à conta, num JSON legível. Chave de serviço. */

type Db = SupabaseClient<Database>;

export async function exportAccountData(db: Db, userId: string, email: string | null) {
  const [cadastro, pedidos, chamados, aviseMe, liberacoes, aceites, newsletter, solar] = await Promise.all([
    db.from("profiles").select("*").eq("id", userId).maybeSingle(),
    db
      .from("orders")
      .select(
        "number, status, created_at, paid_at, delivery, payment_method, subtotal_cents, discount_cents, pix_discount_cents, delivery_fee_cents, total_cents, customer, address, items:order_items(*)",
      )
      .eq("user_id", userId)
      .order("created_at"),
    db
      .from("support_tickets")
      .select("number, type, status, description, created_at, resolved_at, messages:support_messages(author, body, created_at)")
      .eq("user_id", userId)
      .order("created_at"),
    db.from("stock_alerts").select("created_at, notified_at, variant_id, store_id").eq("user_id", userId),
    db.from("sale_release_requests").select("created_at, status, cep, city, state, items").eq("user_id", userId),
    db.from("legal_acceptances").select("version, source, accepted_at").eq("user_id", userId).order("accepted_at"),
    db.from("newsletter_subscribers").select("email, active, created_at").eq("user_id", userId),
    db
      .from("solar_quotes")
      .select("number, created_at, status, name, whatsapp, email, city, state, cep, address, customer_type, bill_kwh, bill_value_cents, answers, message")
      .eq("user_id", userId)
      .order("created_at"),
  ]);

  return {
    sobre: "Cópia dos seus dados pessoais na Intell Solar & Motors (LGPD, art. 18). Valores em centavos.",
    gerado_em: new Date().toISOString(),
    conta: { email },
    cadastro: cadastro.data,
    pedidos: pedidos.data ?? [],
    chamados: chamados.data ?? [],
    avise_me: aviseMe.data ?? [],
    pedidos_de_liberacao: liberacoes.data ?? [],
    aceites_dos_termos: aceites.data ?? [],
    newsletter: newsletter.data ?? [],
    orcamentos_energia_solar: solar.data ?? [],
  };
}
