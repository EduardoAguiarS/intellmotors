import Link from "next/link";
import type { SiteArea } from "@/lib/products";

/**
 * Chamadas cruzadas entre as áreas (ROADMAP A2, 23/11): quem está na mobilidade conhece a energia solar e vice-versa.
 * Discretas e úteis, como o "conheça também" das grandes lojas; nunca perto do botão de comprar.
 * Os links vão para a home da área (ela mesma acerta a área escolhida: menu, cor e WhatsApp).
 */
const INFO = {
  solar: {
    href: "/energia-solar",
    cta: "/energia-solar/orcamento",
    icon: "☀️",
    brand: "Intell Solar",
    title: "Pague menos na conta de luz.",
    text: "Energia solar com projeto, instalação e ligação na distribuidora feitos pela nossa equipe. O orçamento leva 1 minuto.",
    primary: "Pedir orçamento",
    secondary: "Ver kits",
    short: "Também fazemos energia solar",
    shortText: "Pague menos na conta de luz. Orçamento em 1 minuto.",
  },
  mobilidade: {
    href: "/",
    cta: "/",
    icon: "🛵",
    brand: "Intell Motors",
    title: "Mobilidade elétrica para o dia a dia.",
    text: "Patinetes, bikes, motos e triciclos elétricos, com entrega pela equipe da loja e assistência aqui na cidade.",
    primary: "Ver produtos",
    secondary: null,
    short: "Conheça a mobilidade elétrica",
    shortText: "Patinetes, bikes e motos elétricas, com assistência na loja.",
  },
} as const;

/** Bloco grande, para o fim da home de cada área. */
export function CrossAreaBanner({ to }: { to: SiteArea }) {
  const i = INFO[to];
  const solar = to === "solar";
  return (
    <section
      aria-label={`Conheça também: ${i.brand}`}
      className={`relative mt-16 overflow-hidden rounded-[28px] p-8 pb-32 sm:p-12 ${
        solar ? "bg-gradient-to-br from-[#FFF6E5] via-[#FFE7B8] to-[#FFC56B] text-[#14161A]" : "bg-[#14161A] text-white"
      }`}
    >
      <span aria-hidden className={`pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full blur-2xl ${solar ? "bg-white/50" : "bg-[#0A84FF]/35"}`} />
      <span aria-hidden className="pointer-events-none absolute -bottom-6 right-6 select-none text-[110px] leading-none sm:right-12 sm:text-[180px]">
        {i.icon}
      </span>
      <div className="relative max-w-xl">
        <p className={`text-[13px] font-bold uppercase tracking-wide ${solar ? "text-[#8C5508]" : "text-[#7CC0FF]"}`}>Conheça também · {i.brand}</p>
        <h2 className="font-display mt-2 text-[clamp(28px,4vw,44px)] font-semibold leading-[1.05]">{i.title}</h2>
        <p className={`mt-3 text-[16px] ${solar ? "text-[#14161A]/75" : "text-white/70"}`}>{i.text}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={i.cta}
            className={`rounded-full px-6 py-3 text-[15px] font-semibold text-white transition ${solar ? "bg-[#14161A] hover:bg-black" : "bg-[#0A84FF] hover:bg-[#0070E0]"}`}
          >
            {i.primary}
          </Link>
          {i.secondary && (
            <Link href={i.href} className="rounded-full px-6 py-3 text-[15px] font-medium ring-1 ring-[#14161A]/25 transition hover:bg-white/50">
              {i.secondary}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

/** Cartão pequeno: página do produto, pedido pago e orçamento enviado. */
export function CrossAreaCard({ to, lead, className = "" }: { to: SiteArea; lead?: string; className?: string }) {
  const i = INFO[to];
  return (
    <Link
      href={i.href}
      className={`group flex items-center gap-4 rounded-[24px] bg-white p-4 text-left ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-24px_rgba(20,22,26,.45)] sm:p-5 ${className}`}
    >
      <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[30px] ${to === "solar" ? "bg-[#FFF1D6]" : "bg-blue-50"}`}>{i.icon}</span>
      <span className="min-w-0 flex-1">
        {lead && <span className="block text-[12.5px] font-medium text-muted">{lead}</span>}
        <b className="block text-[15.5px] text-ink">{i.short}</b>
        <span className="block text-[13.5px] text-muted">{i.shortText}</span>
      </span>
      <span aria-hidden className="text-[20px] text-muted transition group-hover:translate-x-0.5 group-hover:text-ink">›</span>
    </Link>
  );
}
