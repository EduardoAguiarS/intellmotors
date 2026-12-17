"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { parseBRL } from "@/lib/format";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/*
 * Revisar preços e estoque (17/12/2026, ROADMAP "Decisões de 17/12", item 1). Salva de uma vez o que a pessoa mudou na
 * tabela: preço (da variação, vale para todas as lojas), quantidade contada e custo (da loja escolhida) e "Ativo".
 *
 * Só grava o que mudou em relação ao que a tela mostrou (campos orig_*): assim uma venda que aconteceu enquanto a tela
 * estava aberta não é desfeita por um campo que a pessoa nem tocou. Cada parte exige a permissão dela (produtos,
 * estoque, custo) e o acesso à loja. Uma linha com problema não impede as outras: o resumo diz o que salvou e o que não.
 */

const PATH = "/admin/produtos/revisar";
const NOTE = "Revisão de preços e estoque";

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function back(query: string, kind: "ok" | "erro", msg: string): never {
  const qs = new URLSearchParams(query);
  qs.delete("ok");
  qs.delete("erro");
  qs.set(kind, msg);
  redirect(`${PATH}?${qs}`);
}

export async function saveReview(fd: FormData) {
  const query = text(fd, "back");
  const staff = await getStaff();
  if (!staff || !can(staff, "products", "read")) back(query, "erro", "Seu cargo não pode ver produtos.");

  const canPrice = can(staff, "products", "write");
  const canStock = can(staff, "inventory", "write");
  const canCost = can(staff, "costs", "write");
  const storeId = text(fd, "store_id");
  const scope = await getStoreScope(staff.user_id);
  const storeOk = !!storeId && canSeeStore(scope, storeId);

  // o que mudou, por variação e por produto
  const prices = new Map<string, number>();
  const counts = new Map<string, number>();
  const costs = new Map<string, number>();
  const sites = new Map<string, boolean>();
  const problems: string[] = [];
  const nameOf = (id: string) => text(fd, `name_${id}`) || "item";

  for (const key of new Set([...fd.keys()])) {
    const m = /^(price|qty|cost|site)_(.+)$/.exec(key);
    if (!m) continue;
    const [, kind, id] = m;
    const value = text(fd, key);
    const orig = text(fd, `orig_${kind}_${id}`);
    if (kind === "site") continue; // checkbox: tratado abaixo (desmarcada não vem no formulário)
    if (value === orig) continue;
    if (kind === "qty") {
      if (value === "") continue;
      const n = Number(value);
      if (!Number.isInteger(n) || n < 0 || n > 100000) problems.push(`${nameOf(id)}: quantidade precisa ser um número inteiro, 0 ou mais.`);
      else counts.set(id, n);
      continue;
    }
    const cents = parseBRL(value);
    if (value !== "" && (cents == null || Number.isNaN(cents) || cents < 0)) {
      problems.push(`${nameOf(id)}: ${kind === "price" ? "preço" : "custo"} inválido (use 1.234,56).`);
      continue;
    }
    if (kind === "price") prices.set(id, cents ?? 0);
    else if (cents != null) costs.set(id, cents); // custo apagado não volta a "sem custo": o histórico fica como está
  }
  for (const key of fd.keys()) {
    const m = /^orig_site_(.+)$/.exec(key);
    if (!m) continue;
    const was = text(fd, key) === "1";
    const now = fd.get(`site_${m[1]}`) === "on";
    if (was !== now) sites.set(m[1], now);
  }

  const done = { price: 0, stock: 0, cost: 0, on: 0, off: 0 };
  const supabase = await createClient();
  const db = createServiceClient();

  // 1) preços (antes de ativar: quem preencheu o preço e marcou "Ativo" na mesma vez consegue ativar)
  if (prices.size && !canPrice) problems.push("Seu cargo não pode mudar preços.");
  else
    for (const [variantId, cents] of prices) {
      const { data: cur } = await supabase.from("product_variants").select("promo_price_cents").eq("id", variantId).maybeSingle();
      // promoção maior ou igual ao novo preço deixaria de fazer sentido: cai junto
      const promo = cur?.promo_price_cents != null && cur.promo_price_cents < cents ? cur.promo_price_cents : null;
      const { error } = await supabase.from("product_variants").update({ price_cents: cents, promo_price_cents: promo }).eq("id", variantId);
      if (error)
        problems.push(
          /price_required/.test(error.message)
            ? `${nameOf(variantId)}: está no site, o preço não pode ficar em branco (desative antes).`
            : `${nameOf(variantId)}: ${error.message}`
        );
      else done.price++;
    }

  // 2) pôr no site / tirar do site
  if (sites.size && !canPrice) problems.push("Seu cargo não pode ativar ou desativar produtos.");
  else
    for (const [productId, on] of sites) {
      const { error } = await supabase.from("products").update({ active: on }).eq("id", productId);
      if (error)
        problems.push(
          /price_required/.test(error.message)
            ? `${nameOf(productId)}: para ativar, preencha o preço de todas as variações.`
            : `${nameOf(productId)}: ${error.message}`
        );
      else done[on ? "on" : "off"]++;
    }

  // 3) estoque contado e 4) custo, na loja escolhida
  if ((counts.size || costs.size) && !storeOk) problems.push("Escolha uma loja no seletor do painel para lançar estoque e custo.");
  else {
    if (counts.size && !canStock) problems.push("Seu cargo não pode lançar estoque.");
    else
      for (const [variantId, count] of counts) {
        const { data: row } = await db.from("store_stock").select("stock, reserved").eq("store_id", storeId).eq("variant_id", variantId).maybeSingle();
        const cur = row ?? { stock: 0, reserved: 0 };
        if (count < cur.reserved) {
          problems.push(`${nameOf(variantId)}: há ${cur.reserved} reservada(s) para pedidos; a contagem não pode ser menor.`);
          continue;
        }
        const diff = count - cur.stock;
        if (diff === 0) continue;
        // saldo zero subindo = primeira entrada: leva o custo junto (vira o custo médio da loja, 0059)
        const entry = cur.stock === 0 && diff > 0;
        const cost = entry && canCost ? costs.get(variantId) : undefined;
        const { error } = await db.from("inventory_movements").insert({
          variant_id: variantId,
          store_id: storeId,
          quantity: diff,
          reason: entry ? "entry" : "adjustment",
          actor: staff.user_id,
          note: entry ? `Estoque inicial (${NOTE})` : `Contagem (${NOTE})`,
          unit_cost_cents: cost ?? null,
        });
        if (error) problems.push(`${nameOf(variantId)}: ${error.message}`);
        else {
          done.stock++;
          if (cost != null) {
            costs.delete(variantId);
            done.cost++;
          }
        }
      }

    if (costs.size && !canCost) problems.push("Seu cargo não pode informar custo.");
    else
      for (const [variantId, cents] of costs) {
        const { error } = await db.rpc("set_stock_cost", { p_actor: staff.user_id, p_store: storeId, p_variant: variantId, p_cost: cents });
        if (error) problems.push(`${nameOf(variantId)}: ${error.message}`);
        else done.cost++;
      }
  }

  revalidatePath("/admin/produtos", "layout");
  revalidatePath("/admin/estoque");
  revalidatePath("/", "layout");

  const parts = [
    done.price && `${done.price} preço(s)`,
    done.stock && `${done.stock} estoque(s)`,
    done.cost && `${done.cost} custo(s)`,
    done.on && `${done.on} produto(s) ativado(s)`,
    done.off && `${done.off} desativado(s)`,
  ].filter(Boolean);
  const okMsg = parts.length ? `Salvo: ${parts.join(", ")}.` : "";
  const errMsg = problems.length ? `Não salvou: ${problems.slice(0, 4).join(" · ")}${problems.length > 4 ? ` (e mais ${problems.length - 4})` : ""}` : "";
  if (!okMsg && !errMsg) back(query, "ok", "Nada mudou.");
  // com algum problema, o aviso fica vermelho e diz também o que salvou
  if (errMsg) back(query, "erro", [okMsg, errMsg].filter(Boolean).join(" "));
  back(query, "ok", okMsg);
}
