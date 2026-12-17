import Link from "next/link";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { CARD_SELECT, getCategories, metersOf, specScaleOf, toCards, type ProductCardData } from "@/lib/catalog";
import { getOwner, getSettings } from "@/lib/settings";
import { paymentMethodsText, rulesFor } from "@/lib/payment";
import { brl } from "@/lib/format";
import { waLink } from "@/lib/store";
import { OwnerSeal } from "@/components/store/owner-seal";
import { ProductShelf } from "@/components/store/product-card";
import { HeroShowcase, type HeroItem } from "@/components/store/hero-showcase";
import { BannerStrip } from "@/components/store/banner-strip";
import { HomeStory } from "@/components/store/home-story";
import { SPECS, bannerImageUrl, formatSpec, publicImageUrl } from "@/lib/products";
import { ArrowIcon, CardIcon, ChatIcon, KeyIcon, TruckIcon, WrenchIcon } from "@/components/store/icons";
import { getSiteContact, getSiteStockMap } from "@/lib/site-store";
import { inShowcase } from "@/lib/showcase";
import { AreaSync } from "@/components/store/area-switch";
import { CrossAreaBanner } from "@/components/store/cross-area";

/** Para que serve cada categoria, na língua de quem vai usar. */
const USE: Record<string, { title: string; text: string }> = {
  "patinetes-eletricos": { title: "Para o dia a dia na cidade", text: "Leve, dobrável e fácil de guardar. Do trabalho para casa sem trânsito." },
  "motos-eletricas": { title: "Para rodar a cidade toda", text: "Mais potência e conforto, com espaço para garupa e baú." },
  "triciclos-drift": { title: "Para diversão", text: "Drift seguro para crianças e adultos, no quintal ou na pista." },
  "bikes-eletricas": { title: "Para pedalar sem cansar", text: "Assistência elétrica nas subidas e nos trajetos longos." },
  acessorios: { title: "Para rodar com segurança", text: "Capacetes, luvas, cadeados e o que mais precisar." },
  "pecas-manutencao": { title: "Para manter rodando", text: "Peças originais e manutenção feita na loja." },
};

const installment = (p: ProductCardData) => (p.offer ? `${p.offer.n}x de ${brl(p.offer.each)} sem juros` : null);

export default async function Home() {
  const supabase = await createClient();
  const [{ data: featuredRows }, { data: allRows }, categories, settings, { data: banners }, owner, { data: popup }, stock, contact] = await Promise.all([
    supabase
      .from("featured_products")
      .select(`sort_order, product:products!inner(${CARD_SELECT})`)
      .eq("product.active", true)
      .order("sort_order")
      .limit(12),
    supabase.from("products").select(CARD_SELECT).eq("active", true).order("created_at", { ascending: false }).limit(200),
    getCategories("mobilidade"),
    getSettings(),
    supabase.from("banners").select("id, title, subtitle, image_path, mobile_image_path, link").eq("active", true).in("area", ["mobilidade", "todas"]).order("sort_order").limit(6),
    getOwner(),
    supabase
      .from("home_popup")
      .select("active, media_path, media_type, cta_text, cta_link, allow_reply, instagram_url, updated_at")
      .eq("id", 1)
      .maybeSingle(),
    // multiloja: saldo e contato da loja que o site está mostrando
    getSiteStockMap(),
    getSiteContact(),
  ]);

  // vitrines: esgotado na loja escolhida não aparece (ROADMAP M1)
  const featured = inShowcase(toCards((featuredRows ?? []).map((r) => (r as unknown as { product: unknown }).product), settings, stock)).filter((p) => p.area === "mobilidade");
  const all = toCards(allRows, settings, stock).filter((p) => p.area === "mobilidade");
  const scale = specScaleOf(all);
  const latest = inShowcase(all).slice(0, 10);
  const picks = inShowcase(all.filter((p) => p.binhoPick)).slice(0, 10);

  // hero: uma aba por categoria com TODOS os destaques dela (na ordem de Home e destaques);
  // categoria sem destaque mostra o produto mais novo com foto
  const heroPicks = categories
    .flatMap((c) => {
      const inCategory = featured.filter((x) => x.categorySlug === c.slug && x.cover);
      const fallback = all.find((x) => x.categorySlug === c.slug && x.cover && !x.soldOut);
      return (inCategory.length ? inCategory : fallback ? [fallback] : []).map((p) => ({ c, p }));
    })
    .slice(0, 12);

  // vídeo e descrição dos produtos da vitrine (para "▶ Ver em ação" e a gaveta da ficha técnica)
  const { data: heroExtra } = heroPicks.length
    ? await supabase.from("products").select("slug, video_path, description").in("slug", heroPicks.map((h) => h.p.slug))
    : { data: [] };
  const extra = new Map((heroExtra ?? []).map((e) => [e.slug, e]));

  const heroItems: HeroItem[] = heroPicks
    .map(({ c, p }) => {
      const x = extra.get(p.slug);
      const specs = SPECS.flatMap((s) => {
        const v = (p.specs as Record<string, string | number> | null)?.[s.key];
        return v === undefined || v === null || v === "" ? [] : [{ label: s.name, value: formatSpec(v, s.unit) }];
      });
      return {
        tab: c.name,
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        cover: p.cover,
        priceText: brl(p.price),
        oldPriceText: p.oldPrice ? brl(p.oldPrice) : null,
        installmentText: installment(p),
        off: p.off,
        meters: metersOf(p.specs, scale),
        specs,
        summary: x?.description?.slice(0, 400) ?? null,
        video: x?.video_path ? publicImageUrl(x.video_path) : null,
      } satisfies HeroItem;
    });

  // "qual é o seu trajeto": categorias que têm produto com foto
  const catCover = new Map<string, string>();
  all.forEach((p) => p.categorySlug && p.cover && !catCover.has(p.categorySlug) && catCover.set(p.categorySlug, p.cover));
  const uses = categories.filter((c) => catCover.has(c.slug)).slice(0, 6);

  // valores efetivos: Pix ou cartão online desligado (Configurações → Pagamentos) não aparecem como vantagem
  const effective = rulesFor(settings);
  const pix = effective.pixPct;
  const parcelas = effective.interestFree;

  return (
    <>
      <AreaSync area="mobilidade" />
      {/* janela de abertura (story/reels), editada em Painel → Home e destaques */}
      {popup?.active && popup.media_path && (popup.media_type === "image" || popup.media_type === "video") && (
        <HomeStory
          story={{
            version: popup.updated_at,
            type: popup.media_type,
            src: bannerImageUrl(popup.media_path),
            ctaText: popup.cta_text,
            ctaLink: popup.cta_link,
            allowReply: popup.allow_reply,
            instagramUrl: popup.instagram_url,
            ownerName: owner.name,
            ownerPhoto: owner.photo,
          }}
        />
      )}

      {heroItems.length > 0 ? (
        <HeroShowcase items={heroItems} owner={{ name: owner.name, photo: owner.photo }} />
      ) : (
        <section className="bg-[#14161A] px-5 py-24 text-white">
          <div className="mx-auto max-w-[1200px]">
            <h1 className="font-display max-w-2xl text-[clamp(36px,6vw,64px)] font-semibold leading-[1.03]">
              Mobilidade elétrica para {contact.city} e região.
            </h1>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-[1200px] px-5">
        {/* BANNERS (editados em Painel → Home e destaques) */}
        <BannerStrip banners={banners ?? []} />

        {/* ESCOLHA DO BINHO (marcados no cadastro do produto) */}
        {picks.length > 0 && (
          <section className="pt-16">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-center gap-4">
                <OwnerSeal photo={owner.photo} name={owner.name} size={76} />
                <div>
                  <p className="text-[13px] font-bold uppercase tracking-wide text-[#8C5508]">Escolha do {owner.name}</p>
                  <h2 className="font-display text-[clamp(28px,3.4vw,38px)] font-semibold leading-tight">O {owner.name} recomenda</h2>
                </div>
              </div>
              <a
                href={owner.instagram}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1.5 pb-1 text-[14px] font-medium hover:text-brand-700"
              >
                Siga {owner.handle} <ArrowIcon />
              </a>
            </div>
            <ProductShelf products={picks} scale={scale} label={`Escolha do ${owner.name}`} />
          </section>
        )}

        {/* QUAL É O SEU TRAJETO */}
        {uses.length > 0 && (
          <section className="pt-16">
            <h2 className="font-display text-[clamp(28px,3.4vw,38px)] font-semibold leading-tight">Qual é o seu trajeto?</h2>
            {/* todos do mesmo tamanho: 2, 3 ou 4 por linha conforme a quantidade */}
            <div className={`mt-6 grid gap-4 sm:grid-cols-2 ${uses.length % 4 === 0 ? "lg:grid-cols-4" : uses.length > 2 ? "lg:grid-cols-3" : ""}`}>
              {uses.map((c) => {
                const u = USE[c.slug] ?? { title: c.name, text: "Veja os modelos disponíveis." };
                return (
                  <Link
                    key={c.id}
                    href={`/catalogo?categoria=${c.slug}`}
                    className="group flex h-full flex-col rounded-[24px] bg-white p-2 transition duration-300 hover:-translate-y-1 hover:shadow-[0_22px_44px_-26px_rgba(20,22,26,.45)]"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden rounded-[18px] bg-[#EEF0F3]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={catCover.get(c.slug)}
                        alt=""
                        loading="lazy"
                        className="blend-photo absolute inset-0 m-auto max-h-[80%] max-w-[78%] object-contain transition duration-500 group-hover:scale-[1.05]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col px-4 pb-4 pt-4">
                      <span className="text-[13px] font-medium text-brand-700">{c.name}</span>
                      <h3 className="font-display mt-1 text-[21px] font-semibold leading-tight">{u.title}</h3>
                      <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-muted">{u.text}</p>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-medium text-ink group-hover:text-brand-700">
                        Ver modelos <ArrowIcon className="transition group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* NOVIDADES */}
        {latest.length > 0 && (
          <section className="pt-16">
            <div className="mb-6 flex items-end justify-between gap-4">
              <h2 className="font-display text-[clamp(28px,3.4vw,38px)] font-semibold leading-tight">Novidades</h2>
              <Link href="/catalogo?ordem=novos" className="inline-flex items-center gap-1.5 pb-1 text-[14px] font-medium hover:text-brand-700">
                Ver todos <ArrowIcon />
              </Link>
            </div>
            <ProductShelf products={latest} scale={scale} />
          </section>
        )}

        {/* TEST DRIVE: o laranja como fundo, só aqui */}
        <section className="mt-12 grid items-center gap-8 overflow-hidden rounded-[28px] bg-brand p-8 text-on-brand sm:p-12 md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="font-display max-w-xl text-[clamp(30px,4.4vw,50px)] font-semibold leading-[1.02]">Teste antes de comprar.</h2>
            <p className="mt-3 max-w-md text-[17px] text-[#14161A]/75">
              Venha à loja, suba e dê uma volta. Agende o horário pelo WhatsApp, sem compromisso.
            </p>
            <a
              href={waLink(`Olá! Quero agendar um test drive na loja de ${contact.city}.`, contact.whatsapp)}
              target="_blank"
              rel="noopener"
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#14161A] px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-black"
            >
              Agendar test drive
            </a>
          </div>
          <div className="hidden text-right md:block">
            <KeyIcon className="ml-auto text-[120px] text-[#14161A]/85" />
            <p className="mt-2 text-[14px] font-medium text-[#14161A]/70">{contact.address.split(" — ")[0]}</p>
            <p className="text-[13px] text-[#14161A]/60">{contact.hours}</p>
          </div>
        </section>

        {/* DIFERENCIAIS: em linha, separados por fios */}
        <section className="mt-16 grid rounded-[28px] bg-white sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              [<TruckIcon key="i" />, "Entrega com equipe própria", `Na sua porta em ${contact.city} e região. Fora da área, combinamos pelo WhatsApp.`],
              [
                <CardIcon key="i" />,
                parcelas >= 2 ? `Até ${parcelas}x sem juros` : "Pague como preferir",
                pix > 0 ? `${parcelas >= 2 ? "Ou " : ""}${pix.toLocaleString("pt-BR")}% de desconto no Pix, aprovado na hora.` : `${paymentMethodsText(settings)}.`,
              ],
              [<WrenchIcon key="i" />, "Assistência na loja", "Revisão, peças originais e 12 meses de garantia, aqui na cidade."],
              [<ChatIcon key="i" />, "Atendimento de gente", "Tire dúvidas antes e depois da compra com quem entende do produto."],
            ] as [ReactNode, string, string][]
          ).map(([icon, title, text], k) => (
            <div key={title} className={`p-7 ${k > 0 ? "border-t border-line sm:border-t-0 lg:border-l" : ""} ${k === 2 ? "sm:border-t lg:border-t-0" : ""} ${k === 3 ? "sm:border-l sm:border-t lg:border-t-0" : ""} ${k === 1 ? "sm:border-l" : ""}`}>
              <span className="text-[26px] text-brand">{icon}</span>
              <h3 className="font-display mt-4 text-[18px] font-semibold leading-snug">{title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </section>

        {/* chamada para a outra área (antes do rodapé) */}
        <CrossAreaBanner to="solar" />

        {all.length === 0 && (
          <p className="mt-16 rounded-[24px] bg-white px-6 py-16 text-center text-muted">Nenhum produto à venda ainda.</p>
        )}
      </div>
    </>
  );
}
