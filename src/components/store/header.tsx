import Link from "next/link";
import { getStaff, getUser } from "@/lib/auth";
import { getCart } from "@/lib/cart";
import { getCategories } from "@/lib/catalog";
import { BagIcon, BoltIcon, SearchIcon, UserIcon } from "./icons";
import { MobileSearch } from "./mobile-search";
import { NotificationsBell } from "./notifications-bell";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label="IntellMotors, página inicial" className={`font-display flex items-center gap-2 text-[18px] font-bold ${className}`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-[16px] text-[#14161A]">
        <BoltIcon />
      </span>
      <span>
        Intell<span className="text-brand">Motors</span>
      </span>
    </Link>
  );
}

/** Nome curto para o menu: "Patinetes elétricos" → "Patinetes", "Peças e manutenção" → "Peças". */
const shortName = (name: string) => name.split(/\s+/)[0];

export async function StoreHeader() {
  const [user, staff, cart, categories] = await Promise.all([getUser(), getStaff(), getCart(), getCategories()]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-black/[.07] bg-white">
        <div className="mx-auto flex h-12 max-w-[1200px] items-center gap-5 px-5 text-[13px]">
          <Logo />

          <nav aria-label="Categorias" className="hidden flex-1 items-center justify-center gap-7 whitespace-nowrap lg:flex">
            {categories.slice(0, 6).map((c) => (
              <Link key={c.id} href={`/catalogo?categoria=${c.slug}`} title={c.name} className="text-[13.5px] text-ink/75 transition hover:text-ink">
                {shortName(c.name)}
              </Link>
            ))}
            <Link href="/catalogo?ofertas=1" className="text-[13.5px] font-medium text-brand-700 transition hover:text-ink">Ofertas</Link>
          </nav>

          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <form action="/catalogo" className="group relative hidden md:block">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[15px] text-muted" />
              <input
                name="q"
                placeholder="Buscar"
                aria-label="Buscar produtos"
                className="h-8 w-28 rounded-full bg-black/[.05] pl-8 pr-3 text-[13px] outline-none transition-all placeholder:text-muted focus:w-56 focus:bg-white focus:ring-2 focus:ring-brand/40"
              />
            </form>
            <MobileSearch />
            {staff && (
              <Link href="/admin" className="hidden rounded-full px-3 py-1.5 text-ink/80 hover:bg-black/[.05] sm:block">Painel</Link>
            )}
            <Link
              href={user ? "/conta" : "/entrar"}
              aria-label={user ? "Minha conta e pedidos" : "Entrar"}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[18px] text-ink/80 hover:bg-black/[.05]"
            >
              <UserIcon />
            </Link>
            {/* notificações: resposta do suporte e mudança de status dos pedidos (só logado) */}
            {user && <NotificationsBell userId={user.id} />}
            <Link
              href="/carrinho"
              aria-label={`Sacola${cart.count ? `, ${cart.count} ite${cart.count === 1 ? "m" : "ns"}` : ""}`}
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-[19px] text-ink/80 hover:bg-black/[.05]"
            >
              <BagIcon />
              {cart.count > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                  {cart.count}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* celular: categorias em uma linha que rola */}
        <nav aria-label="Categorias" className="flex gap-5 overflow-x-auto px-5 pb-2.5 text-[13px] lg:hidden">
          {categories.map((c) => (
            <Link key={c.id} href={`/catalogo?categoria=${c.slug}`} className="whitespace-nowrap text-ink/80">{shortName(c.name)}</Link>
          ))}
          <Link href="/catalogo?ofertas=1" className="whitespace-nowrap text-ink/80">Ofertas</Link>
        </nav>
      </header>

      <div className="bg-white py-2.5 text-center text-[12.5px] text-ink-2">
        Entrega com equipe própria em Presidente Venceslau e região.{" "}
        <Link href="/catalogo" className="text-brand-700 hover:underline">Consulte seu CEP na página do produto</Link>
      </div>
    </>
  );
}
