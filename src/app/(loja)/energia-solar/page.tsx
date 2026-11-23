import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CARD_SELECT, getCategories, metersOf, specScaleOf, toCards } from "@/lib/catalog";
import { getOwner, getSettings } from "@/lib/settings";
import { brl } from "@/lib/format";
import { SOLAR_SPECS, formatSpec, publicImageUrl } from "@/lib/products";
import { getOnlineStores, getSiteContact, storeContact } from "@/lib/site-store";
import { formatWhatsapp } from "@/lib/stores";
import { waLink } from "@/lib/store";
import { SOLAR_CUSTOMER_TYPES } from "@/lib/solar";
import { HeroShowcase, type HeroItem } from "@/components/store/hero-showcase";
import { BannerStrip } from "@/components/store/banner-strip";
import { ProductShelf } from "@/components/store/product-card";
import { SolarQuickQuote } from "@/components/store/solar-quick-quote";
import { CrossAreaBanner } from "@/components/store/cross-area";

export const metadata: Metadata = {
  title: "Energia solar",
  description: "Kits de energia solar com instalação completa para casa, comércio, propriedade rural e indústria. Peça um orçamento.",
};

const PASSOS = [
  { n: "1", t: "Você envia a conta de luz", d: "Pelo site, em poucos minutos. Se não tiver a conta à mão, informe o valor médio." },
  { n: "2", t: "A gente monta o projeto", d: "Calculamos o sistema para o seu consumo e o seu telhado e mandamos o orçamento." },
  { n: "3", t: "Instalação pela nossa equipe", d: "Equipe da loja faz a instalação completa." },
  { n: "4", t: "Ligação na distribuidora", d: "Cuidamos da documentação para o sistema ser ligado na rede e acompanhamos depois." },
];

const VANTAGENS = [
  { i: "💡", t: "Menos gasto com a conta de luz", d: "Você passa a gerar parte (ou toda) a energia que consome." },
  { i: "🌱", t: "Energia limpa", d: "Gerada pelo sol, sem barulho e sem fumaça." },
  { i: "🏡", t: "Valoriza o imóvel", d: "O sistema fica no imóvel e trabalha por muitos anos." },
  { i: "🤝", t: "Atendimento perto de você", d: "Loja física, equipe própria e suporte depois da instalação." },
];

const FAQ = [
  { q: "Preciso mandar a conta de luz?", a: "Ajuda bastante: é por ela que a gente vê o seu consumo real. Se não tiver agora, é só digitar o valor médio da conta." },
  { q: "A minha conta de luz fica guardada onde?", a: "Num arquivo privado, que só a equipe da loja consegue abrir pelo painel. Ela é usada só para o seu orçamento." },
  { q: "O preço do kit é o preço final?", a: "É um valor de referência. O orçamento final depende do seu consumo, do telhado e da instalação, e é combinado com o vendedor pelo WhatsApp." },
];

export default async function EnergiaSolarHome() {
  const supabase = await createClient();
  const [categories, settings, owner, contact, onlineStores, { data: banners }, { data: featuredRows }] = await Promise.all([
    getCategories("solar"),
    getSettings(),
    getOwner(),
    getSiteContact(),
    getOnlineStores(),
    supabase.from("banners").select("id, title, subtitle, image_path, mobile_image_path, link").eq("active", true).in("area", ["solar", "todas"]).order("sort_order").limit(6),
    supabase.from("featured_products").select("product_id, sort_order").order("sort_order"),
  ]);

  // kits ativos das categorias solares (sempre "só orçamento": nunca aparecem como esgotados)
  const { data: rows } = categories.length
    ? await supabase.from("products").select(CARD_SELECT).eq("active", true).in("category_id", categories.map((c) => c.id)).order("created_at", { ascending: false }).limit(200)
    : { data: [] };
  const kits = toCards(rows, settings, null);
  const scale = specScaleOf(kits);
  const featured = new Map((featuredRows ?? []).map((f) => [f.product_id, f.sort_order ?? 0]));

  // vitrine: uma aba por categoria de kit; destaques primeiro (ordem de Home e destaques), depois os demais com foto
  const heroPicks = categories
    .flatMap((c) => {
      const inCat = kits.filter((k) => k.categorySlug === c.slug && k.cover);
      const feat = inCat.filter((k) => featured.has(k.id)).sort((a, b) => (featured.get(a.id) ?? 0) - (featured.get(b.id) ?? 0));
      return (feat.length ? feat : inCat).slice(0, 6).map((p) => ({ c, p }));
    })
    .slice(0, 12);
  const { data: heroExtra } = heroPicks.length
    ? await supabase.from("products").select("slug, video_path, description").in("slug", heroPicks.map((h) => h.p.slug))
    : { data: [] };
  const extra = new Map((heroExtra ?? []).map((e) => [e.slug, e]));
  const heroItems: HeroItem[] = heroPicks.map(({ c, p }) => {
    const x = extra.get(p.slug);
    return {
      tab: c.name,
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      cover: p.cover,
      priceText: brl(p.price),
      oldPriceText: p.oldPrice ? brl(p.oldPrice) : null,
      installmentText: "a partir de · orçamento pelo WhatsApp",
      off: p.off,
      meters: metersOf(p.specs, scale),
      specs: SOLAR_SPECS.flatMap((s) => {
        const v = p.specs?.[s.key];
        return v === undefined || v === null || v === "" ? [] : [{ label: s.name, value: formatSpec(v, s.unit) }];
      }),
      summary: x?.description?.slice(0, 400) ?? null,
      video: x?.video_path ? publicImageUrl(x.video_path) : null,
      ctaLabel: "Pedir orçamento",
      ctaHref: `/energia-solar/orcamento?kit=${encodeURIComponent(p.slug)}`,
    } satisfies HeroItem;
  });
  const picks = kits.filter((k) => k.binhoPick).slice(0, 10);

  return (
    <div className="pb-12">
      {heroItems.length > 0 ? (
        <HeroShowcase items={heroItems} owner={{ name: owner.name, photo: owner.photo }} />
      ) : (
        <section className="bg-[#14161A] px-5 py-16 text-white sm:py-24">
          <div className="mx-auto max-w-[1100px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-semibold">☀️ Intell Solar</span>
            <h1 className="font-display mt-4 max-w-3xl text-[clamp(34px,6vw,60px)] font-semibold leading-[1.05]">
              Energia solar para {contact.city} e região.
            </h1>
            <p className="mt-4 max-w-xl text-[17px] text-white/75">
              Gere a sua própria energia e pague menos na conta de luz. Projeto, instalação e acompanhamento feitos pela nossa equipe.
            </p>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-[1200px] px-5">
        <div className="relative z-10 -mt-6 sm:-mt-10">
          <SolarQuickQuote />
        </div>

        <BannerStrip banners={banners ?? []} />

        {picks.length > 0 && (
          <section className="pt-16">
            <p className="text-[13px] font-bold uppercase tracking-wide text-[#8C5508]">Escolha do {owner.name}</p>
            <h2 className="font-display text-[clamp(28px,3.4vw,38px)] font-semibold leading-tight">Os kits que o {owner.name} recomenda</h2>
            <div className="mt-6"><ProductShelf products={picks} scale={scale} label={`Escolha do ${owner.name}`} /></div>
          </section>
        )}

        {kits.length > 0 && (
          <section className="pt-16">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-[clamp(28px,3.4vw,38px)] font-semibold leading-tight">Todos os kits</h2>
              <Link href="/catalogo" className="pb-1 text-[14px] font-medium hover:text-brand-700">Ver no catálogo →</Link>
            </div>
            <ProductShelf products={kits.slice(0, 12)} scale={scale} label="Kits de energia solar" />
          </section>
        )}

        <section id="como-funciona" className="scroll-mt-24 pt-16">
          <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Como funciona</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PASSOS.map((p) => (
              <li key={p.n} className="rounded-[24px] bg-white p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-[16px] font-bold text-brand-700">{p.n}</span>
                <b className="mt-4 block text-[16px]">{p.t}</b>
                <p className="mt-1.5 text-[14px] text-muted">{p.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="pt-16">
          <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Para quem é</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SOLAR_CUSTOMER_TYPES.map((t) => (
              <Link key={t.id} href={`/energia-solar/orcamento?tipo=${t.id}`} className="flex flex-col items-center gap-2 rounded-[24px] bg-white p-6 text-center transition hover:-translate-y-0.5">
                <span className="text-[34px]">{t.icon}</span>
                <b className="text-[15px]">{t.label}</b>
              </Link>
            ))}
          </div>
        </section>

        <section className="pt-16">
          <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Por que vale a pena</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {VANTAGENS.map((v) => (
              <div key={v.t} className="flex gap-4 rounded-[24px] bg-white p-6">
                <span className="text-[28px]">{v.i}</span>
                <span>
                  <b className="block text-[16px]">{v.t}</b>
                  <span className="mt-1 block text-[14px] text-muted">{v.d}</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="pt-16">
          <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Perguntas frequentes</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="rounded-[20px] bg-white p-5">
                <summary className="cursor-pointer text-[15.5px] font-semibold">{f.q}</summary>
                <p className="mt-2 text-[14.5px] text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {onlineStores.length > 0 && (
          <section className="pt-16">
            <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Nossas lojas</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {onlineStores.map((s) => {
                const c = storeContact(s);
                const wa = s.whatsapp_solar || c.whatsapp;
                return (
                  <div key={s.id} className="flex flex-col rounded-[24px] bg-white p-6">
                    <b className="text-[16px]">{s.name}</b>
                    <span className="mt-1 text-[13.5px] text-muted">{c.address}</span>
                    <span className="text-[13px] text-muted">{c.hours}</span>
                    <a
                      href={waLink("Olá! Quero saber sobre energia solar.", wa)}
                      target="_blank"
                      rel="noopener"
                      className="mt-4 inline-flex w-fit rounded-full bg-[#25D366] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1DA851]"
                    >
                      WhatsApp · {formatWhatsapp(wa)}
                    </a>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        {/* chamada para a outra área (antes do rodapé) */}
        <CrossAreaBanner to="mobilidade" />
      </div>
    </div>
  );
}
