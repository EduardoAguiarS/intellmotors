import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/*
 * Ajudantes dos testes de banco. Cada execução cria lojas e produtos próprios (prefixo "teste-") e apaga tudo no fim.
 * Usa só lojas que NÃO são a principal, para não mexer no estoque que o site mostra.
 */

const DEV_REF = "bhmorbmeiedtaltiabyy"; // banco de desenvolvimento: testes NUNCA rodam nele

const url = process.env.SUPABASE_TEST_URL ?? "";
const key = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";
if (!url || !key) throw new Error("Faltam SUPABASE_TEST_URL e SUPABASE_TEST_SERVICE_ROLE_KEY (arquivo .env.test.local).");
if (url.includes(DEV_REF)) throw new Error("Os testes de banco NUNCA rodam no banco de desenvolvimento. Confira o .env.test.local.");

export const db = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

export const RUN = `teste-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const created = { stores: [] as string[], products: [] as string[], variants: [] as string[] };

/** Loja de teste (nunca a principal). */
export async function novaLoja(nome: string, opts: { active?: boolean } = {}) {
  const { data, error } = await db
    .from("stores")
    .insert({ slug: `${RUN}-${nome}`, name: `Teste ${nome}`, city: "Teste", state: "SP", active: opts.active ?? true })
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

/** Movimentação na loja (entrada, ajuste…). Devolve o erro do banco, se houver. */
export async function movimentar(
  variantId: string,
  storeId: string,
  quantity: number,
  reason: Database["public"]["Enums"]["movement_reason"] = "entry",
) {
  const { error } = await db.from("inventory_movements").insert({ variant_id: variantId, store_id: storeId, quantity, reason, note: RUN });
  return error;
}

/** Saldo da variação na loja (sem linha = zero). */
export async function saldo(variantId: string, storeId: string) {
  const { data, error } = await db.from("store_stock").select("stock, reserved").eq("variant_id", variantId).eq("store_id", storeId).maybeSingle();
  if (error) throw error;
  return data ?? { stock: 0, reserved: 0 };
}

/** Apaga tudo o que esta execução criou. */
export async function limpar() {
  const steps: [string, () => PromiseLike<{ error: unknown }>][] = [
    ["movimentações", () => db.from("inventory_movements").delete().in("variant_id", created.variants)],
    ["avise-me", () => db.from("stock_alerts").delete().in("variant_id", created.variants)],
    ["saldos", () => db.from("store_stock").delete().in("variant_id", created.variants)],
    ["produtos", () => db.from("products").delete().in("id", created.products)],
    ["lojas", () => db.from("stores").delete().in("id", created.stores)],
  ];
  for (const [nome, run] of steps) {
    const { error } = await run();
    if (error) console.warn(`Limpeza (${nome}) falhou:`, error);
  }
}
