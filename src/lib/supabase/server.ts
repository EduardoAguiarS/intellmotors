import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import type { Database } from "./database.types";

/** Cliente com a sessão do usuário (RLS aplicada). Usar em Server Components, Route Handlers e Server Actions. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // chamado de um Server Component: o middleware já renova a sessão
          }
        },
      },
    }
  );
}

type Actor = { id: string | null; via: "painel" | "site" | "sistema" };

/**
 * Quem está logado nesta requisição, conferido no Supabase (não confia no cookie sem verificar).
 * Usado para o banco registrar a autoria das gravações feitas com a chave de serviço (migration 0040).
 * Fora de uma requisição (sem cookies/cabeçalhos), é o "sistema".
 */
async function currentActor(): Promise<Actor> {
  let via: Actor["via"];
  try {
    const path = (await headers()).get("x-pathname") ?? "";
    via = path.startsWith("/admin") ? "painel" : "site";
  } catch {
    return { id: null, via: "sistema" };
  }
  try {
    const { data } = await (await createClient()).auth.getUser();
    return { id: data.user?.id ?? null, via };
  } catch {
    return { id: null, via };
  }
}

/**
 * Cliente com service role: ignora RLS. SÓ em código de servidor (webhooks, jobs, carrinho anônimo).
 *
 * Autoria: em toda GRAVAÇÃO (não em leitura) envia ao banco quem está logado (x-actor) e por onde (x-actor-via).
 * O banco só aceita esses cabeçalhos vindos da chave de serviço, que nunca vai ao navegador. A pessoa é
 * conferida uma vez por cliente criado, e só se ele gravar algo.
 */
export function createServiceClient() {
  let who: Promise<Actor> | null = null;
  return createAdminClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const method = (init?.method ?? "GET").toUpperCase();
          if (method === "GET" || method === "HEAD") return fetch(input, init);
          who ??= currentActor();
          const actor = await who;
          const h = new Headers(init?.headers);
          if (actor.id) h.set("x-actor", actor.id);
          h.set("x-actor-via", actor.via);
          return fetch(input, { ...init, headers: h });
        },
      },
    }
  );
}
