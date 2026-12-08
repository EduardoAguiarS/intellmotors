import Link from "next/link";
import { Suspense } from "react";
import { getStaff, getUser } from "@/lib/auth";
import { getOnlineStores, getSiteStore, isSiteStoreConfirmed, storeContact } from "@/lib/site-store";
import { getSiteArea } from "@/lib/site-area";
import { AreaSwitch } from "./area-switch";
import { StorePicker } from "./store-picker";
import { getCart } from "@/lib/cart";
import { getCategories } from "@/lib/catalog";
import { BrandLogo } from "@/components/brand";
import { BagIcon, SearchIcon, UserIcon } from "./icons";
import { MobileSearch } from "./mobile-search";
import { NotificationsBell } from "./notifications-bell";
import { StoreMenu } from "./store-menu";
import { LoginLink } from "./login-link";

/** Logo Intell Solar & Motors. */
export function Logo({ className = "", home = "/" }: { className?: string; home?: string }) {
  return (
    <Link href={home} aria-label="Intell Solar & Motors, página inicial" className={`shrink-0 ${className}`}>
      <BrandLogo priority />
    </Link>
  );
}

/** Nome curto para o menu: "Patinetes elétricos" → "Patinetes", "Peças e manutenção" → "Peças". */
const shortName = (name: string) => name.split(/\s+/)[0];

export async function StoreHeader() {
  const [user, staff, cart, categories, onlineStores, siteStore] = await Promise.all([
    getUser(), getStaff(), getCart(), getCategories(await getSiteArea()), getOnlineStores(), getSiteStore(),
  ]);
  // multiloja: com duas ou mais lojas vendendo pelo site, a faixa azul mostra "Sua loja" (com troca)
  const contact = storeContact(siteStore);
  const pickerStores = onlineStores.map((s) => {
    const c = storeContact(s);
    return { id: s.id, name: s.name, city: s.city, address: c.address, hours: c.hours, pickup: c.pickup, lat: s.latitude, lng: s.longitude };
  });

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-black/[.07] bg-white">
        <div className="mx-auto flex h-12 max-w-[1200px] items-center gap-3 px-4 text-[13px] sm:h-14 sm:gap-5 sm:px-5">
          <Logo home={(await getSiteArea()) === "solar" ? "/energia-solar" : "/"} />
          <AreaSwitch area={await getSiteArea()} className="hidden md:grid" />

          <nav aria-label="Categorias" className="hidden flex-1 items-center justify-center gap-5 whitespace-nowrap lg:flex xl:gap-7">
            {categories.slice(0, 6).map((c) => (
              <Link key={c.id} href={`/catalogo?categoria=${c.slug}`} title={c.name} className="text-[13.5px] text-ink/75 transition hover:text-ink">
                {shortName(c.name)}
              </Link>
            ))}
            {(await getSiteArea()) === "solar" ? (
              <Link href="/energia-solar/orcamento" className="text-[13.5px] font-medium text-brand-700 transition hover:text-ink">Pedir orçamento</Link>
            ) : (
              <Link href="/catalogo?ofertas=1" className="text-[13.5px] font-medium text-brand-700 transition hover:text-ink">Ofertas</Link>
            )}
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
            {user ? (
              <Link
                href="/conta"
                aria-label="Minha conta e pedidos"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[18px] text-ink/80 hover:bg-black/[.05]"
              >
                <UserIcon />
              </Link>
            ) : (
              // depois de entrar, volta para a página onde estava (08/12/2026)
              <LoginLink label="Entrar" className="flex h-9 w-9 items-center justify-center rounded-full text-[18px] text-ink/80 hover:bg-black/[.05]">
                <UserIcon />
              </LoginLink>
            )}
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
            {/* celular e tablet: menu em tela cheia (categorias, conta, suporte e, para a equipe, o painel) */}
            <StoreMenu categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} isStaff={!!staff} loggedIn={!!user} />
          </div>
        </div>
        {/* celular: a chave fica numa linha própria, embaixo do logo */}
        <div className="flex justify-center px-4 pb-2.5 md:hidden">
          <AreaSwitch area={await getSiteArea()} />
        </div>
      </header>

      {/* faixa informativa: azul do logo (azul = informação; laranja = compra) */}
      <div className="bg-blue-50 px-4 py-2.5 text-center text-[12.5px] text-blue-800">
        {pickerStores.length > 1 && siteStore ? (
          <Suspense fallback={<span>📍 Sua loja: <b>{contact.name}</b></span>}>
            {/* key: ao trocar de loja o seletor recomeça fechado (a página recarrega com a loja nova) */}
            <StorePicker key={siteStore.id} stores={pickerStores} currentId={siteStore.id} confirmed={await isSiteStoreConfirmed()} />
          </Suspense>
        ) : (
          <>
            Entrega com equipe própria em {contact.city} e região.{" "}
            <Link href="/catalogo" className="font-semibold text-blue-700 underline-offset-2 hover:underline">Consulte seu CEP na página do produto</Link>
          </>
        )}
      </div>
    </>
  );
}
