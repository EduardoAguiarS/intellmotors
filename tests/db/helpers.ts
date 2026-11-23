import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/*
 * Ajudantes dos testes de banco. Cada execução cria lojas, produtos, cupons, áreas e clientes próprios
 * (prefixo "teste-") e apaga tudo no fim. Lojas de teste nunca são a principal.
 */

type Enums = Database["public"]["Enums"];
type Db = SupabaseClient<Database>;

const DEV_REF = "bhmorbmeiedtaltiabyy"; // banco de desenvolvimento: testes NUNCA rodam nele

const url = process.env.SUPABASE_TEST_URL ?? "";
const anonKey = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";
if (!url || !serviceKey || !anonKey)
  throw new Error("Faltam SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY e SUPABASE_TEST_SERVICE_ROLE_KEY (arquivo .env.test.local).");
if (url.includes(DEV_REF)) throw new Error("Os testes de banco NUNCA rodam no banco de desenvolvimento. Confira o .env.test.local.");

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

/** Cliente com a chave de serviço (vê e mexe em tudo): monta e confere os dados dos testes. */
export const db: Db = createClient<Database>(url, serviceKey, opts);

export const RUN = `teste-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const created = {
  stores: [] as string[],
  products: [] as string[],
  variants: [] as string[],
  users: [] as string[],
  coupons: [] as string[],
  areas: [] as string[],
};

// ---------------------------------------------------------------- lojas, produtos e estoque

/** Loja de teste (nunca a principal). */
export async function novaLoja(nome: string, o: { active?: boolean; online?: boolean; pickup?: boolean } = {}) {
  const { data, error } = await db
    .from("stores")
    .insert({
      slug: `${RUN}-${nome}`,
      name: `Teste ${nome}`,
      city: "Teste",
      state: "SP",
      active: o.active ?? true,
      online: o.online ?? false,
      pickup_enabled: o.pickup ?? true,
    })
    .select("id")
    .single();
  if (error) throw error;
  created.stores.push(data.id);
  return data.id;
}

/** Produto inativo (não aparece no site) com uma variação de R$ 100,00. Retorna o id da variação. */
export async function novaVariacao() {
  const n = created.products.length + 1;
  const { data: p, error: e1 } = await db
    .from("products")
    .insert({ name: `${RUN} produto ${n}`, slug: `${RUN}-produto-${n}`, active: false })
    .select("id")
    .single();
  if (e1) throw e1;
  created.products.push(p.id);
  const { data: v, error: e2 } = await db.from("product_variants").insert({ product_id: p.id, price_cents: 10000 }).select("id").single();
  if (e2) throw e2;
  created.variants.push(v.id);
  return v.id;
}

/** Produto ATIVO (o checkout recusa produto inativo) com uma variação de R$ 100,00. */
export async function novaVariacaoAtiva() {
  const v = await novaVariacao();
  const { error } = await db.from("products").update({ active: true }).eq("id", created.products[created.products.length - 1]);
  if (error) throw error;
  return v;
}

/** Movimentação na loja (entrada, ajuste…). Devolve o erro do banco, se houver. */
export async function movimentar(variantId: string, storeId: string, quantity: number, reason: Enums["movement_reason"] = "entry") {
  const { error } = await db.from("inventory_movements").insert({ variant_id: variantId, store_id: storeId, quantity, reason, note: RUN });
  return error;
}

/** Saldo da variação na loja (sem linha = zero). */
export async function saldo(variantId: string, storeId: string) {
  const { data, error } = await db.from("store_stock").select("stock, reserved").eq("variant_id", variantId).eq("store_id", storeId).maybeSingle();
  if (error) throw error;
  return data ?? { stock: 0, reserved: 0 };
}

/** Loja principal do banco (criada pela 0030). */
export async function lojaPrincipal() {
  const { data, error } = await db.from("stores").select("id").eq("is_default", true).single();
  if (error) throw error;
  return data.id;
}

// ---------------------------------------------------------------- entrega, cupons e configurações

/** Área atendida pela loja (faixa de CEP, frete e frete grátis acima de). */
export async function novaArea(storeId: string, cepStart: string, cepEnd: string, fee: number, freeAbove: number | null = null) {
  const { data, error } = await db
    .from("service_areas")
    .insert({ name: `${RUN} área`, store_id: storeId, cep_start: cepStart, cep_end: cepEnd, delivery_fee_cents: fee, free_above_cents: freeAbove, active: true })
    .select("id")
    .single();
  if (error) throw error;
  created.areas.push(data.id);
  return data.id;
}

type CouponInsert = Database["public"]["Tables"]["coupons"]["Insert"];

/** Cupom de teste. O código é sempre em maiúsculas (o checkout compara assim). */
export async function novoCupom(sufixo: string, c: Omit<CouponInsert, "code">) {
  const code = `${RUN}-${sufixo}`.toUpperCase();
  const { data, error } = await db.from("coupons").insert({ ...c, code }).select("id, code").single();
  if (error) throw error;
  created.coupons.push(data.id);
  return data;
}

/** Configurações da loja (linha 1). Se o banco não tiver, cria com os padrões. */
export async function configuracoes() {
  const { data } = await db.from("store_settings").select("*").eq("id", 1).maybeSingle();
  if (data) return data;
  const { data: novo, error } = await db.from("store_settings").insert({ id: 1 }).select("*").single();
  if (error) throw error;
  return novo;
}

// ---------------------------------------------------------------- clientes, carrinho e checkout

/** CPF válido aleatório (o cadastro pode exigir CPF único). */
function gerarCpf() {
  const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (d: number[]) => {
    const s = d.reduce((acc, x, i) => acc + x * (d.length + 1 - i), 0);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  n.push(dv(n));
  n.push(dv(n));
  return n.join("");
}

const digitos = (k: number) => Array.from({ length: k }, () => Math.floor(Math.random() * 10)).join("");

export type Cliente = { id: string; client: Db; email: string; password: string };

/**
 * Cliente de verdade (conta no Auth do banco de testes), já logado.
 * completo = cadastro com nome, CPF, nascimento, WhatsApp e endereço (CEP 99990100, área de teste).
 */
export async function novoCliente(o: { completo?: boolean } = {}): Promise<Cliente> {
  const n = created.users.length + 1;
  const email = `${RUN}-cliente${n}@example.com`;
  const password = `Senha-${RUN}-Aa1!`;
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw error ?? new Error("Cliente de teste não foi criado");
  const id = data.user.id;
  created.users.push(id);

  const completo = o.completo ?? true;
  const { error: pe } = await db.from("profiles").upsert({
    id,
    full_name: "Cliente Teste",
    ...(completo
      ? {
          cpf: gerarCpf(),
          birth_date: "1990-12-25",
          whatsapp: `55189${digitos(8)}`,
          cep: "99990100",
          street: "Rua Teste",
          number: "1",
          district: "Centro",
          city: "Teste",
          state: "SP",
        }
      : {}),
  });
  if (pe) throw pe;

  const client = createClient<Database>(url, anonKey, opts);
  const { error: se } = await client.auth.signInWithPassword({ email, password });
  if (se) throw se;
  return { id, client, email, password };
}

/** Deixa o carrinho do cliente na loja e com exatamente estes itens ([variação, quantidade]). */
export async function carrinho(userId: string, storeId: string, itens: [string, number][]) {
  let { data: cart } = await db.from("carts").select("id").eq("user_id", userId).maybeSingle();
  if (cart) {
    const { error } = await db.from("carts").update({ store_id: storeId }).eq("id", cart.id);
    if (error) throw error;
  } else {
    const r = await db.from("carts").insert({ user_id: userId, store_id: storeId }).select("id").single();
    if (r.error) throw r.error;
    cart = r.data;
  }
  const cartId = cart.id;
  await db.from("cart_items").delete().eq("cart_id", cartId);
  if (itens.length) {
    const { error } = await db.from("cart_items").insert(itens.map(([variant_id, quantity]) => ({ cart_id: cartId, variant_id, quantity })));
    if (error) throw error;
  }
  return cartId;
}

export type Quote = {
  errors: string[];
  subtotal: number;
  discount: number;
  pix_discount: number;
  fee: number;
  fee_reason: string | null;
  free_missing: number | null;
  total: number;
  cep_status: string | null;
  store_id: string;
  other_store_id: string | null;
  other_store_fee: number | null;
};

/** Cotação do checkout, como a tela pede (checkout_quote, com o cliente logado). */
export async function cotar(
  c: Cliente,
  a: { delivery?: Enums["delivery_method"]; cep?: string; cupom?: string; pagamento?: Enums["payment_method"] } = {},
) {
  const { data, error } = await c.client.rpc("checkout_quote", {
    p_delivery: a.delivery ?? "delivery",
    p_cep: a.cep,
    p_coupon_code: a.cupom,
    p_payment: a.pagamento ?? "mercadopago_card",
  });
  if (error) throw error;
  return data as unknown as Quote;
}

// ---------------------------------------------------------------- limpeza

/** Apaga tudo o que esta execução criou (na ordem que o banco exige). */
export async function limpar() {
  const pedidos = created.users.length
    ? ((await db.from("orders").select("id").in("user_id", created.users)).data ?? []).map((o) => o.id)
    : [];
  const carrinhos = created.users.length
    ? ((await db.from("carts").select("id").in("user_id", created.users)).data ?? []).map((c) => c.id)
    : [];

  const steps: [string, () => PromiseLike<{ error: unknown }>][] = [
    ["movimentações", () => db.from("inventory_movements").delete().in("variant_id", created.variants)],
    ["resgates de cupom", () => db.from("coupon_redemptions").delete().in("order_id", pedidos)],
    ["pagamentos", () => db.from("payments").delete().in("order_id", pedidos)],
    ["itens de pedido", () => db.from("order_items").delete().in("order_id", pedidos)],
    ["pedidos", () => db.from("orders").delete().in("id", pedidos)],
    ["itens do carrinho", () => db.from("cart_items").delete().in("cart_id", carrinhos)],
    ["carrinhos", () => db.from("carts").delete().in("id", carrinhos)],
    ["avise-me", () => db.from("stock_alerts").delete().in("variant_id", created.variants)],
    ["saldos", () => db.from("store_stock").delete().in("variant_id", created.variants)],
    ["lojas do cupom", () => db.from("coupon_stores").delete().in("coupon_id", created.coupons)],
    ["cupons", () => db.from("coupons").delete().in("id", created.coupons)],
    ["áreas", () => db.from("service_areas").delete().in("id", created.areas)],
    ["produtos", () => db.from("products").delete().in("id", created.products)],
    ["mensagens de chamados", async () => {
      const ids = ((await db.from("support_tickets").select("id").in("user_id", created.users)).data ?? []).map((t) => t.id);
      return db.from("support_messages").delete().in("ticket_id", ids);
    }],
    ["chamados", () => db.from("support_tickets").delete().in("user_id", created.users)],
    // pedido pago gera aviso para a equipe da loja (push): precisa sair antes da loja
    ["avisos da equipe", () => db.from("staff_notifications").delete().in("store_id", created.stores)],
    ["lojas", () => db.from("stores").delete().in("id", created.stores)],
  ];
  for (const [nome, run] of steps) {
    const { error } = await run();
    if (error) console.warn(`Limpeza (${nome}) falhou:`, error);
  }
  for (const id of created.users) {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) console.warn("Limpeza (cliente) falhou:", error);
  }
}

// ---------------------------------------------------------------- equipe, visitante e pedidos (permissões)

const equipe: string[] = [];

/** Visitante do site (sem login): só a chave pública. */
export function visitante(): Db {
  return createClient<Database>(url, anonKey, opts);
}

/**
 * Pessoa da equipe, já logada. lojas = "todas" ou a lista de lojas que ela pode ver.
 * Cargos vêm da 0046 (Superadmin, Vendedor, Estoque).
 */
export async function novaEquipe(cargo: "Superadmin" | "Vendedor" | "Estoque", lojas: string[] | "todas"): Promise<Cliente> {
  const p = await novoCliente({ completo: false });
  const { data: role, error: re } = await db.from("roles").select("id").eq("name", cargo).single();
  if (re) throw re;
  const { error } = await db
    .from("staff_users")
    .insert({ user_id: p.id, role_id: role.id, display_name: `${RUN} ${cargo}`, all_stores: lojas === "todas" });
  if (error) throw error;
  equipe.push(p.id);
  if (lojas !== "todas" && lojas.length) {
    const { error: ae } = await db.from("staff_store_access").insert(lojas.map((store_id) => ({ user_id: p.id, store_id })));
    if (ae) throw ae;
  }
  return p;
}

/** Pedido de verdade (retirada, Pix) feito pelo cliente na loja. Retorna o id do pedido. */
export async function fazerPedido(c: Cliente, storeId: string, variantId: string, qtd = 1) {
  await carrinho(c.id, storeId, [[variantId, qtd]]);
  const { data, error } = await c.client.rpc("create_order", { p_delivery: "pickup", p_payment: "mercadopago_pix" });
  if (error) throw error;
  return data.id;
}

/** Tira o acesso da equipe criada nos testes (antes de apagar as contas em limpar()). */
export async function limparEquipe() {
  for (const [nome, run] of [
    ["acesso às lojas", () => db.from("staff_store_access").delete().in("user_id", equipe)],
    ["equipe", () => db.from("staff_users").delete().in("user_id", equipe)],
  ] as [string, () => PromiseLike<{ error: unknown }>][]) {
    const { error } = await run();
    if (error) console.warn(`Limpeza (${nome}) falhou:`, error);
  }
}
