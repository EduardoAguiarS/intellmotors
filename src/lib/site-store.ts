/**
 * Loja do cliente no SITE (multiloja, etapa 4 em docs/MULTILOJA.md). Só servidor.
 *
 * Qual loja o site mostra para cada pessoa, nesta ordem:
 *   1. a escolhida neste aparelho (cookie "loja"), se ela vender pelo site;
 *   2. a preferida da conta (profiles.preferred_store_id), para quem está logado;
 *   3. a loja principal.
 * Só entram lojas ativas com "Vende pelo site" ligado (stores.online, 0042). Com uma loja só no site,
 * o cliente nem vê escolha: tudo é da principal, como antes.
 *
 * Se o banco falhar, o site continua de pé com os dados de `STORE` (lib/store.ts): nunca quebra a loja.
 */
import { cache } from "react";
import { cookies, headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { STORE } from "@/lib/store";
import { STORE_COLUMNS, formatWhatsapp, storeAddress, storesForArea, type Store } from "@/lib/stores";

export const SITE_STORE_COOKIE = "loja";

/** Dados de contato prontos para a tela (WhatsApp, endereço, horário) de uma loja. */
export type StoreContact = {
  id: string | null;
  name: string;
  city: string;
  /** "5518997664152" (para o link do WhatsApp) */
  whatsapp: string;
  /** "(18) 99766-4152" */
  whatsappDisplay: string;
  address: string;
  hours: string;
  pickup: boolean;
};

/** Dados fixos do código: só se o banco não responder (o site não pode cair por causa disso). */
const FALLBACK: StoreContact = {
  id: null,
  name: "Intell Presidente Venceslau",
  city: "Presidente Venceslau",
  whatsapp: STORE.whatsapp,
  whatsappDisplay: STORE.whatsappDisplay,
  address: STORE.address,
  hours: STORE.hours,
  pickup: true,
};

export function storeContact(s: Store | null | undefined): StoreContact {
  if (!s) return FALLBACK;
  const whatsapp = s.whatsapp || FALLBACK.whatsapp;
  return {
    id: s.id,
    name: s.name,
    city: s.city,
    whatsapp,
    whatsappDisplay: formatWhatsapp(whatsapp),
    address: s.street ? storeAddress(s) : FALLBACK.address,
    hours: s.hours || FALLBACK.hours,
    pickup: s.pickup_enabled !== false,
  };
}

// sem tipos de propósito: a coluna "online" (0042) entra nos tipos com `npm run db:types`
const db = () => createServiceClient() as unknown as SupabaseClient;

/** Lojas que vendem pelo site, na ordem do painel (a principal primeiro em caso de empate). Uma vez por requisição. */
export const getOnlineStores = cache(async (): Promise<Store[]> => {
  const { data, error } = await db()
    .from("stores")
    .select(STORE_COLUMNS)
    .eq("active", true)
    .eq("online", true)
    .order("is_default", { ascending: false })
    .order("sort_order")
    .order("name");
  if (error) {
    // 0042 ainda não aplicada (sem a coluna "online"): só a principal, como antes
    const { data: principal } = await db().from("stores").select(STORE_COLUMNS).eq("is_default", true).maybeSingle();
    return principal ? [principal as Store] : [];
  }
  // tipo de loja (0061): só as que atendem a área que a pessoa está vendo (as que atendem as duas sempre entram)
  return storesForArea((data ?? []) as Store[], await currentSiteArea());
});

/**
 * Área do site desta requisição: mesma regra de lib/site-area (repetida porque site-area importa este arquivo).
 * Fora de uma requisição (sem headers), mobilidade.
 */
async function currentSiteArea(): Promise<"solar" | "mobilidade"> {
  try {
    if (((await headers()).get("x-pathname") ?? "").startsWith("/energia-solar")) return "solar";
    return (await cookies()).get("area")?.value === "solar" ? "solar" : "mobilidade";
  } catch {
    return "mobilidade";
  }
}

/** Uma loja pelo id (ativa ou não): pedido, chamado. Uma vez por requisição. */
export const getStoreById = cache(async (id: string | null | undefined): Promise<Store | null> => {
  if (!id) return null;
  const { data } = await db().from("stores").select(STORE_COLUMNS).eq("id", id).maybeSingle();
  return (data as Store) ?? null;
});

/** A loja que o site está mostrando para quem abriu esta página. */
export const getSiteStore = cache(async (): Promise<Store | null> => {
  const stores = await getOnlineStores();
  if (!stores.length) return null;
  const pick = (id: string | null | undefined) => (id ? stores.find((s) => s.id === id) ?? null : null);

  const fromCookie = pick((await cookies()).get(SITE_STORE_COOKIE)?.value);
  if (fromCookie) return fromCookie;

  if (stores.length > 1) {
    try {
      const sb = await createClient();
      const { data: auth } = await sb.auth.getUser();
      if (auth.user) {
        const { data: prof } = await (sb as unknown as SupabaseClient)
          .from("profiles")
          .select("preferred_store_id")
          .eq("id", auth.user.id)
          .maybeSingle();
        const preferred = pick((prof as { preferred_store_id?: string | null } | null)?.preferred_store_id);
        if (preferred) return preferred;
      }
    } catch {
      /* sem sessão: segue para a principal */
    }
  }
  return stores.find((s) => s.is_default) ?? stores[0];
});

export type StockMap = Map<string, { stock: number; reserved: number }>;

/**
 * Saldo de cada variação NA LOJA que o site está mostrando. `null` quando é a loja principal: o número da
 * variação (product_variants.stock/reserved) já é o dela desde a 0038, então não precisa buscar nada.
 * Variação que a loja nunca teve não aparece no mapa = saldo zero. Uma vez por requisição.
 */
export const getSiteStockMap = cache(async (): Promise<StockMap | null> => {
  const store = await getSiteStore();
  if (!store || store.is_default) return null;
  const { data } = await createServiceClient().from("store_stock").select("variant_id, stock, reserved").eq("store_id", store.id);
  return new Map((data ?? []).map((r) => [r.variant_id, { stock: r.stock, reserved: r.reserved }]));
});

/** Troca o saldo das variações pelo da loja do site (sem mapa = deixa como está, é a principal). */
export function withStoreStock<V extends { id: string; stock: number; reserved: number }>(variants: V[], map: StockMap | null): V[] {
  if (!map) return variants;
  return variants.map((v) => {
    const s = map.get(v.id);
    return { ...v, stock: s?.stock ?? 0, reserved: s?.reserved ?? 0 };
  });
}

/** Contato da loja que o site está mostrando (WhatsApp, endereço, horário). */
export async function getSiteContact(): Promise<StoreContact> {
  return storeContact(await getSiteStore());
}

/**
 * A pessoa ESCOLHEU a loja (ROADMAP A3, 22/11)? Sim quando há cookie deste aparelho ou loja preferida na conta,
 * apontando para uma loja que vende pelo site. Com uma loja só no site, sempre sim (não há o que escolher).
 * Sem loja confirmada: janela "Onde você está?" na 1ª visita e confirmação antes da sacola, do WhatsApp e do checkout.
 */
export const isSiteStoreConfirmed = cache(async (): Promise<boolean> => {
  const stores = await getOnlineStores();
  if (stores.length <= 1) return true;
  const valid = (id: string | null | undefined) => !!id && stores.some((s) => s.id === id);
  if (valid((await cookies()).get(SITE_STORE_COOKIE)?.value)) return true;
  try {
    const sb = await createClient();
    const { data: auth } = await sb.auth.getUser();
    if (auth.user) {
      const { data: prof } = await (sb as unknown as SupabaseClient)
        .from("profiles")
        .select("preferred_store_id")
        .eq("id", auth.user.id)
        .maybeSingle();
      return valid((prof as { preferred_store_id?: string | null } | null)?.preferred_store_id);
    }
  } catch {
    /* sem sessão: não confirmada */
  }
  return false;
});

/**
 * Produto em outra loja (08/12/2026): lojas que vendem pelo site e têm saldo das variações pedidas.
 * Usado quando a opção acabou na loja escolhida: a página oferece "Comprar desta loja".
 */
export async function otherStoresStock(variantIds: string[], stores: Store[]) {
  if (!variantIds.length || !stores.length) return [];
  const { data } = await createServiceClient()
    .from("store_stock")
    .select("store_id, variant_id, stock, reserved")
    .in("variant_id", variantIds)
    .in("store_id", stores.map((s) => s.id));
  const byStore = new Map<string, { store: Store; items: { variantId: string; available: number }[] }>();
  for (const r of data ?? []) {
    const available = r.stock - r.reserved;
    const store = stores.find((s) => s.id === r.store_id);
    if (available <= 0 || !store) continue;
    const e = byStore.get(store.id) ?? { store, items: [] };
    e.items.push({ variantId: r.variant_id, available });
    byStore.set(store.id, e);
  }
  return [...byStore.values()];
}
