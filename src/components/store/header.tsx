import Link from "next/link";
import { getStaff, getUser } from "@/lib/auth";
import { getCart } from "@/lib/cart";
import { getCategories } from "@/lib/catalog";
import { STORE } from "@/lib/store";
import { createClient } from "@/lib/supabase/server";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`font-display flex items-center gap-2.5 text-[21px] font-extrabold tracking-tight ${className}`}>
      <span className="flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-gradient-to-br from-brand to-[#ffb45c] text-[19px] text-white shadow-[0_6px_16px_-6px_rgba(247,147,30,.8)]">
        ⚡
      </span>
      <span>Intell<span className="text-brand">Motors</span></span>
    </Link>
  );
}

export async function StoreHeader() {
  const [user, staff, cart, categories] = await Promise.all([getUser(), getStaff(), getCart(), getCategories()]);

  let firstName: string | null = null;
  if (user) {
    const supabase = await createClient();
    const { data } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    firstName = data?.full_name?.split(" ")[0] ?? user.email?.split("@")[0] ?? null;
  }

  return (
    <>
      <div className="hidden bg-ink text-[12.5px] text-[#c9cdd6] md:block">
        <div className="mx-auto flex max-w-[1240px] justify-between gap-3 px-6 py-[7px]">
          <span>📍 {STORE.address} · entrega com equipe própria na região</span>
          <span>{STORE.hours} · <b className="text-white">{STORE.whatsappDisplay}</b></span>
        </div>
      </div>

      <div className="sticky top-0 z-40">
        <header className="border-b border-ink/5 bg-white/85 backdrop-blur-xl backdrop-saturate-150">
          <div className="mx-auto grid max-w-[1240px] grid-cols-[auto_1fr] items-center gap-3 px-6 py-3 md:h-[76px] md:grid-cols-[auto_1fr_auto] md:gap-7 md:py-0">
            <Logo />
            <form
              action="/catalogo"
              className="col-span-2 row-start-2 flex h-[46px] items-center rounded-full border border-line bg-bg pl-4 pr-1.5 transition focus-within:border-brand focus-within:bg-white focus-within:ring-4 focus-within:ring-brand/15 md:col-span-1 md:row-start-auto"
            >
              <input name="q" placeholder="Buscar patinete, moto elétrica, triciclo…" className="w-full bg-transparent text-sm outline-none" />
              <button aria-label="Buscar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-white">🔍</button>
            </form>
            <nav className="flex items-center justify-end gap-1 text-sm">
              {staff && (
                <Link href="/admin" className="hidden rounded-full px-3 py-2 font-medium text-ink-2 hover:bg-line-2 sm:inline-flex">
                  ⚙️ Painel
                </Link>
              )}
              {user ? (
                <form action="/auth/sair" method="post" className="flex items-center">
                  <span className="hidden items-center gap-2 px-2 font-medium text-ink-2 sm:flex">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-brand to-[#ffb45c] text-[11px] font-bold uppercase text-white">
                      {firstName?.slice(0, 2) ?? "?"}
                    </span>
                    {firstName}
                  </span>
                  <button className="rounded-full px-3 py-2 font-medium text-muted hover:bg-line-2">Sair</button>
                </form>
              ) : (
                <Link href="/entrar" className="rounded-full px-3 py-2 font-medium text-ink-2 hover:bg-line-2">
                  👤 <span className="hidden sm:inline">Entrar</span>
                </Link>
              )}
              <Link href="/carrinho" className="ml-1 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 font-semibold text-white hover:bg-[#262a33]">
                🛒 <span className="hidden sm:inline">Carrinho</span>
                {cart.count > 0 && (
                  <span className="rounded-full bg-brand px-2 py-px text-xs font-bold">{cart.count}</span>
                )}
              </Link>
            </nav>
          </div>
        </header>

        <div className="border-b border-ink/5 bg-white/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1240px] gap-0.5 overflow-x-auto px-6">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/catalogo?categoria=${c.slug}`}
                className="whitespace-nowrap border-b-2 border-transparent px-3.5 py-3 text-sm font-medium text-ink-2 transition hover:border-brand hover:text-ink"
              >
                {c.name}
              </Link>
            ))}
            <Link
              href="/catalogo?ofertas=1"
              className="whitespace-nowrap border-b-2 border-transparent px-3.5 py-3 text-sm font-semibold text-brand-700 transition hover:border-brand"
            >
              Ofertas
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
