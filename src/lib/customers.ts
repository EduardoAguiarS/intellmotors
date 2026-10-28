import { createServiceClient } from "@/lib/supabase/server";

/*
 * Clientes do painel. O e-mail fica em auth.users (fora do alcance das políticas RLS),
 * então a lista é montada com a chave de serviço. SÓ chame depois de conferir a permissão
 * "customers:read" (requirePermission).
 */

/** Status que contam como compra feita (pago em diante). */
export const PAID_STATUSES = ["paid", "preparing", "out_for_delivery", "ready_for_pickup", "delivered"];

export type CustomerRow = {
  id: string;
  name: string | null;
  email: string | null;
  whatsapp: string | null;
  cpf: string | null;
  city: string | null;
  state: string | null;
  createdAt: string | null;
  provider: string | null; // "email" | "google"
  orders: number; // pedidos pagos
  spent: number; // centavos
  lastOrder: string | null;
  pendingOrders: number; // aguardando pagamento
  isStaff: boolean;
};

type AuthUser = { id: string; email?: string; created_at?: string; app_metadata?: { provider?: string } };

/** Todas as contas (e-mail, data, provedor). Só no servidor, depois de checar a permissão. */
export async function allAuthUsers() {
  const sb = createServiceClient();
  const out: AuthUser[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data) break;
    out.push(...(data.users as AuthUser[]));
    if (data.users.length < 1000) break;
  }
  return out;
}

/**
 * Lojas (multiloja · 3d-3): `storeIds` null = rede toda (todas as contas). Com lojas, só aparece quem comprou
 * ou abriu chamado nelas, e pedidos/gasto contam só essas lojas (decisão em docs/MULTILOJA.md, seção 1).
 */
export async function listCustomers(storeIds: string[] | null = null): Promise<CustomerRow[]> {
  const sb = createServiceClient();
  let qOrders = sb.from("orders").select("user_id, status, total_cents, created_at").not("user_id", "is", null);
  if (storeIds) qOrders = qOrders.in("store_id", storeIds);
  const [users, { data: profiles }, { data: orders }, { data: staff }, { data: tickets }] = await Promise.all([
    allAuthUsers(),
    sb.from("profiles").select("id, full_name, whatsapp, cpf, city, state, created_at"),
    qOrders,
    sb.from("staff_users").select("user_id"),
    storeIds
      ? sb.from("support_tickets").select("user_id").in("store_id", storeIds)
      : Promise.resolve({ data: null as { user_id: string | null }[] | null }),
  ]);

  const prof = new Map((profiles ?? []).map((p) => [p.id, p]));
  const staffIds = new Set((staff ?? []).map((s) => s.user_id));
  const agg = new Map<string, { orders: number; spent: number; last: string | null; pending: number }>();
  for (const o of orders ?? []) {
    if (!o.user_id) continue;
    const a = agg.get(o.user_id) ?? { orders: 0, spent: 0, last: null, pending: 0 };
    if (PAID_STATUSES.includes(o.status)) {
      a.orders++;
      a.spent += o.total_cents;
      if (o.created_at && (!a.last || o.created_at > a.last)) a.last = o.created_at;
    } else if (o.status === "awaiting_payment") a.pending++;
    agg.set(o.user_id, a);
  }
  // com filtro de loja: só quem tem pedido (qualquer status) ou chamado nessas lojas
  const inStores = storeIds
    ? new Set([...agg.keys(), ...(orders ?? []).map((o) => o.user_id), ...(tickets ?? []).map((t) => t.user_id)].filter(Boolean))
    : null;

  return users.filter((u) => !inStores || inStores.has(u.id)).map((u) => {
    const p = prof.get(u.id);
    const a = agg.get(u.id);
    return {
      id: u.id,
      name: p?.full_name ?? null,
      email: u.email ?? null,
      whatsapp: p?.whatsapp ?? null,
      cpf: p?.cpf ?? null,
      city: p?.city ?? null,
      state: p?.state ?? null,
      createdAt: p?.created_at ?? u.created_at ?? null,
      provider: u.app_metadata?.provider ?? null,
      orders: a?.orders ?? 0,
      spent: a?.spent ?? 0,
      lastOrder: a?.last ?? null,
      pendingOrders: a?.pending ?? 0,
      isStaff: staffIds.has(u.id),
    };
  });
}

/* ---------- busca, filtro e ordem (tela de clientes e exportação) ---------- */

export type CustomerQuery = { q?: string; filtro?: string; ordem?: string };

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function fmtPhone(d: string | null) {
  const n = (d ?? "").replace(/\D/g, "");
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return d ?? "";
}

export function filterSortCustomers(rows: CustomerRow[], { q = "", filtro = "todos", ordem = "recentes" }: CustomerQuery) {
  let list = rows.filter((c) => !c.isStaff || c.orders > 0); // equipe só aparece se comprou
  if (filtro === "compradores") list = list.filter((c) => c.orders > 0);
  if (filtro === "sem-compra") list = list.filter((c) => c.orders === 0);
  if (filtro === "aguardando") list = list.filter((c) => c.pendingOrders > 0);
  if (q.trim()) {
    const t = norm(q.trim());
    const digits = q.replace(/\D/g, "");
    list = list.filter(
      (c) =>
        norm(`${c.name ?? ""} ${c.email ?? ""} ${c.city ?? ""}`).includes(t) ||
        (digits.length >= 3 && `${c.whatsapp ?? ""} ${c.cpf ?? ""}`.includes(digits))
    );
  }
  const by: Record<string, (a: CustomerRow, b: CustomerRow) => number> = {
    recentes: (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
    gasto: (a, b) => b.spent - a.spent,
    ultima: (a, b) => (b.lastOrder ?? "").localeCompare(a.lastOrder ?? ""),
    nome: (a, b) => (a.name ?? a.email ?? "").localeCompare(b.name ?? b.email ?? "", "pt-BR"),
  };
  return list.sort(by[ordem] ?? by.recentes);
}

/** O cliente tem pedido ou chamado em alguma destas lojas? (acesso de quem é só de algumas lojas) */
export async function customerInStores(id: string, storeIds: string[]) {
  const sb = createServiceClient();
  const [{ count: o }, { count: t }] = await Promise.all([
    sb.from("orders").select("*", { count: "exact", head: true }).eq("user_id", id).in("store_id", storeIds),
    sb.from("support_tickets").select("*", { count: "exact", head: true }).eq("user_id", id).in("store_id", storeIds),
  ]);
  return (o ?? 0) + (t ?? 0) > 0;
}

/**
 * Um cliente com dados completos, pedidos, chamados e avise-me.
 * `storeIds` (multiloja): mostra só pedidos, chamados e avise-me dessas lojas; null = todas.
 */
export async function getCustomer(id: string, storeIds: string[] | null = null) {
  const sb = createServiceClient();
  let qOrders = sb
    .from("orders")
    .select("id, number, status, total_cents, created_at, delivery, store_id, items:order_items(product_name, variant_name, quantity)")
    .eq("user_id", id)
    .order("created_at", { ascending: false });
  let qTickets = sb.from("support_tickets").select("id, number, type, status, created_at, store_id").eq("user_id", id).order("created_at", { ascending: false });
  let qAlerts = sb
    .from("stock_alerts")
    .select("id, created_at, notified_at, variant:product_variants(name, product:products(name, slug))")
    .eq("user_id", id)
    .order("created_at", { ascending: false });
  if (storeIds) {
    qOrders = qOrders.in("store_id", storeIds);
    qTickets = qTickets.in("store_id", storeIds);
    qAlerts = qAlerts.in("store_id", storeIds);
  }
  const [{ data: user }, { data: profile }, { data: orders }, { data: tickets }, { data: alerts }] = await Promise.all([
    sb.auth.admin.getUserById(id),
    sb.from("profiles").select("*").eq("id", id).maybeSingle(),
    qOrders,
    qTickets,
    qAlerts,
  ]);
  if (!user?.user) return null;
  return { user: user.user, profile, orders: orders ?? [], tickets: tickets ?? [], alerts: alerts ?? [] };
}

/** Avise-me: quem está esperando cada produto/variação voltar ao estoque. `storeIds` null = todas as lojas. */
export async function listStockAlerts(storeIds: string[] | null = null) {
  const sb = createServiceClient();
  let q = sb
    .from("stock_alerts")
    .select("id, email, created_at, variant_id, variant:product_variants(name, stock, reserved, product:products(id, name, slug))")
    .is("notified_at", null)
    .order("created_at", { ascending: true });
  if (storeIds) q = q.in("store_id", storeIds);
  const { data } = await q;
  type Row = {
    id: string;
    email: string;
    created_at: string | null;
    variant_id: string;
    variant: { name: string; stock: number; reserved: number; product: { id: string; name: string; slug: string } | null } | null;
  };
  const groups = new Map<string, { variantId: string; product: string; productId: string | null; slug: string | null; variant: string; available: number; emails: { email: string; at: string | null }[] }>();
  for (const r of (data ?? []) as unknown as Row[]) {
    const g = groups.get(r.variant_id) ?? {
      variantId: r.variant_id,
      product: r.variant?.product?.name ?? "Produto removido",
      productId: r.variant?.product?.id ?? null,
      slug: r.variant?.product?.slug ?? null,
      variant: r.variant?.name ?? "",
      available: Math.max(0, (r.variant?.stock ?? 0) - (r.variant?.reserved ?? 0)),
      emails: [],
    };
    g.emails.push({ email: r.email, at: r.created_at });
    groups.set(r.variant_id, g);
  }
  return [...groups.values()].sort((a, b) => b.emails.length - a.emails.length);
}
