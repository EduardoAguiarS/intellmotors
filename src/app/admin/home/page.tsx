import { getAdminAreaCookie } from "@/lib/admin-area-server";
import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Chip, Field, Flash, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { BannerImageInput } from "@/components/admin/banner-image-input";
import { PopupMediaInput } from "@/components/admin/popup-media-input";
import { bannerImageUrl, publicImageUrl, sortImages } from "@/lib/products";
import { addFeatured, deleteBanner, moveBanner, moveFeatured, removeFeatured, saveBanner, savePopup } from "./actions";

export const metadata = { title: "Home e destaques" };

type Banner = {
  id: string;
  title: string | null;
  subtitle: string | null;
  area: string;
  image_path: string;
  mobile_image_path: string | null;
  link: string | null;
  sort_order: number | null;
  active: boolean | null;
};

type Featured = {
  product_id: string;
  product: {
    name: string;
    active: boolean | null;
    category: { name: string; area: string | null } | null;
    images: { storage_path: string; sort_order: number | null }[] | null;
  } | null;
};

/** Área do produto na home: kits das categorias solares vão para a home solar; o resto, para a de mobilidade. */
const areaOf = (c: { area: string | null } | null | undefined) => (c?.area === "solar" ? "solar" : "mobilidade");

const arrowCls = "h-7 w-7 rounded-lg border border-line bg-white text-xs disabled:opacity-30";

export default async function HomeAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ editar?: string; ok?: string; erro?: string }>;
}) {
  const staff = await requirePermission("content", "read");
  const canWrite = can(staff, "content", "write");
  const { editar, ok, erro } = await searchParams;
  const supabase = await createClient();

  const [{ data: bannerRows }, { data: featuredRows }, { data: productRows }, { data: popup }] = await Promise.all([
    supabase.from("banners").select("id, title, subtitle, image_path, mobile_image_path, link, sort_order, active, area").order("sort_order"),
    supabase
      .from("featured_products")
      .select("product_id, sort_order, product:products(name, active, category:categories(name, area), images:product_images(storage_path, sort_order))")
      .order("sort_order"),
    // só produtos que aparecem no site (categoria visível): peças e materiais nunca vão para a vitrine
    supabase.from("products").select("id, name, category:categories!inner(area, site_visible)").eq("active", true).eq("category.site_visible", true).order("name"),
    supabase.from("home_popup").select("active, media_path, media_type, cta_text, cta_link, allow_reply, instagram_url").eq("id", 1).maybeSingle(),
  ]);

  // painel por área (ROADMAP A4): banners da área escolhida e os de "todas"
  const area = await getAdminAreaCookie();
  const banners = ((bannerRows ?? []) as Banner[]).filter((b) => !area || area === "geral" || b.area === "todas" || b.area === area);
  // destaques também por área: na tela Solar só os kits, na de Mobilidade só os produtos dela; em Geral, todos
  const inArea = (a: "solar" | "mobilidade") => !area || area === "geral" || a === area;
  const allFeatured = (featuredRows ?? []) as unknown as Featured[];
  const featured = allFeatured.filter((f) => inArea(areaOf(f.product?.category)));
  const editing = banners.find((b) => b.id === editar) ?? null;
  const featuredIds = new Set(allFeatured.map((f) => f.product_id));
  const candidates = ((productRows ?? []) as unknown as { id: string; name: string; category: { area: string | null } | null }[]).filter(
    (p) => !featuredIds.has(p.id) && inArea(areaOf(p.category)),
  );
  const showAreaChip = !area || area === "geral";

  return (
    <>
      <PageHeader
        title={area === "solar" ? "Home solar: banners e kits em destaque" : "Home e destaques"}
        desc="O que aparece na página inicial da loja."
        actions={
          <Link href={area === "solar" ? "/energia-solar" : "/"} target="_blank" className={btn("default", "sm")}>
            Ver a home ↗
          </Link>
        }
      />
      <Flash ok={ok} erro={erro} />

      {/* JANELA AO ABRIR O SITE (só na home de mobilidade) */}
      {area !== "solar" && (
      <>
      <h2 id="janela" className="font-display mb-1 scroll-mt-6 text-lg font-semibold">Janela ao abrir o site</h2>
      <p className="mb-4 text-sm text-muted">
        Um story ou reels em tela cheia quando a pessoa abre a home. Aparece uma vez por visita: voltando para a home, não aparece de
        novo até fechar o navegador. Cada vez que você salva, volta a aparecer para todo mundo.
      </p>
      <Card className="mb-10 p-6">
        <form action={savePopup}>
          <fieldset disabled={!canWrite}>
            <PopupMediaInput current={popup?.media_path ?? null} currentType={popup?.media_type ?? null} />
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Field label="Texto do botão" hint="Opcional. Ex.: Ver oferta, Quero o meu.">
                <input name="cta_text" maxLength={40} defaultValue={popup?.cta_text ?? ""} placeholder="Ver oferta" className={inputCls} />
              </Field>
              <Field label="Link do botão" hint="Ex.: /produto/nome-do-produto ou /catalogo?categoria=patinetes-eletricos">
                <input name="cta_link" defaultValue={popup?.cta_link ?? ""} placeholder="/catalogo" className={inputCls} />
              </Field>
            </div>
            <Field
              label="Post no Instagram"
              hint="Opcional. Se este vídeo também foi postado no Instagram, cole o link: aparece o botão “Ver no Instagram”, que abre em nova guia."
            >
              <input
                name="instagram_url"
                defaultValue={popup?.instagram_url ?? ""}
                placeholder="https://www.instagram.com/reel/…"
                className={inputCls}
              />
            </Field>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Toggle
                name="allow_reply"
                defaultChecked={popup?.allow_reply ?? true}
                label="Reações e “responder”"
                hint="Como no Instagram: a pessoa reage (🔥😍👏) ou escreve, e a mensagem vai para o WhatsApp da loja."
              />
              <Toggle name="active" defaultChecked={popup?.active ?? false} label="Ligada" hint="Desligada fica guardada aqui, mas não aparece na loja." />
            </div>
            {canWrite && <SubmitButton className={`${btn("primary")} mt-6`}>Salvar janela</SubmitButton>}
          </fieldset>
        </form>
      </Card>

      </>
      )}

      {/* BANNERS */}
      <h2 className="font-display mb-1 text-lg font-semibold">Banners</h2>
      <p className="mb-4 text-sm text-muted">
        Aparecem logo abaixo da vitrine do topo, na ordem desta lista. Com mais de um, viram um carrossel. Sem nenhum ativo, a faixa não aparece.
      </p>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_400px]">
        <Card>
          {banners.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-muted">Nenhum banner ainda. Crie o primeiro no formulário de banner.</p>
          ) : (
            <ul>
              {banners.map((b, i) => (
                <li
                  key={b.id}
                  className={`flex flex-wrap items-center gap-4 px-4 py-3 ${i > 0 ? "border-t border-line-2" : ""} ${
                    b.id === editar ? "bg-brand-50" : ""
                  }`}
                >
                  {canWrite && (
                    <div className="flex gap-1">
                      <form action={moveBanner.bind(null, b.id, "up")}>
                        <button disabled={i === 0} aria-label="Subir" className={arrowCls}>↑</button>
                      </form>
                      <form action={moveBanner.bind(null, b.id, "down")}>
                        <button disabled={i === banners.length - 1} aria-label="Descer" className={arrowCls}>↓</button>
                      </form>
                    </div>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={bannerImageUrl(b.image_path)}
                    alt=""
                    className={`aspect-[8/3] w-40 shrink-0 rounded-xl object-cover ${b.active ? "" : "opacity-50 grayscale"}`}
                  />
                  {/* no celular o texto desce para a linha de baixo (não espreme o título ao lado da imagem) */}
                  <div className="min-w-[10rem] flex-1">
                    <b className="block break-words sm:truncate">{b.title ?? <span className="font-normal text-muted">Sem título (só a imagem)</span>}</b>
                    {b.subtitle && <span className="block truncate text-xs text-muted">{b.subtitle}</span>}
                    <span className="mt-0.5 block truncate text-xs text-muted">{b.link ? `→ ${b.link}` : "Sem link"}</span>
                  </div>
                  <Chip tone={b.active ? "ok" : "neutral"}>{b.active ? "Ativo" : "Inativo"}</Chip>
                  <Link href={`/admin/home?editar=${b.id}#formulario`} className={btn("default", "sm")}>
                    {canWrite ? "Editar" : "Ver"}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div id="formulario" className="scroll-mt-24 space-y-5 xl:sticky xl:top-6">
          <Card className="p-6">
            <form action={saveBanner.bind(null, editing?.id ?? null)} key={editing?.id ?? "novo"}>
              <fieldset disabled={!canWrite}>
                <Section first title={editing ? "Editar banner" : "Novo banner"}>
                  <span className="mt-3 block text-[13px] font-semibold text-ink-2">Imagem (computador)</span>
                  <BannerImageInput current={editing?.image_path} />
                  <span className="mt-4 block text-[13px] font-semibold text-ink-2">
                    Imagem para celular <span className="font-normal text-muted">(opcional, recomendado)</span>
                  </span>
                  <div className="max-w-[220px]">
                    <BannerImageInput
                      current={editing?.mobile_image_path}
                      name="mobile_image_path"
                      aspect="aspect-[4/5]"
                      hint="1080 × 1350 px (vertical) ou 1080 × 1080"
                      removable
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    💡 O banner nunca é cortado: aparece inteiro, no formato enviado. Sem a versão de celular, o celular mostra a do
                    computador (menor). Nada é escrito por cima da arte: o título, se houver, vira uma legenda embaixo dela.
                  </p>
                  <Field label="Título" hint="Opcional. Legenda embaixo da arte. Se a arte já diz tudo, deixe vazio.">
                    <input name="title" maxLength={80} defaultValue={editing?.title ?? ""} className={inputCls} />
                  </Field>
                  <Field label="Subtítulo" hint="Opcional. Uma frase curta.">
                    <input name="subtitle" maxLength={160} defaultValue={editing?.subtitle ?? ""} className={inputCls} />
                  </Field>
                  <Field label="Link" hint="Para onde o banner leva. Ex.: /catalogo?categoria=patinetes-eletricos ou /produto/nome-do-produto">
                    <input name="link" defaultValue={editing?.link ?? ""} placeholder="/catalogo" className={inputCls} />
                  </Field>
                  <div className="mt-5">
                    <Field label="Área do site" hint="Em qual home o banner aparece.">
                    <select name="area" defaultValue={editing?.area ?? (area === "solar" ? "solar" : "mobilidade")} className={inputCls}>
                      <option value="mobilidade">🛵 Mobilidade</option>
                      <option value="solar">☀️ Energia solar</option>
                      <option value="todas">As duas</option>
                    </select>
                  </Field>
                  <Toggle name="active" defaultChecked={editing ? editing.active !== false : true} label="Ativo" hint="Inativo fica guardado aqui, mas some da loja." />
                  </div>
                </Section>
                {canWrite && (
                  <div className="mt-6 flex flex-wrap gap-2">
                    <SubmitButton className={btn("primary")}>{editing ? "Salvar" : "Criar banner"}</SubmitButton>
                    {editing && <Link href="/admin/home" className={btn("ghost")}>Cancelar</Link>}
                  </div>
                )}
              </fieldset>
            </form>
            {canWrite && editing && (
              <form action={deleteBanner.bind(null, editing.id)} className="mt-4 border-t border-line-2 pt-4">
                <SubmitButton confirm="Excluir este banner?" className={btn("danger", "sm")}>Excluir banner</SubmitButton>
              </form>
            )}
          </Card>
        </div>
      </div>

      {/* DESTAQUES */}
      <h2 id="destaques" className="font-display mb-1 mt-10 scroll-mt-6 text-lg font-semibold">
        {area === "solar" ? "Kits em destaque" : "Destaques"}
      </h2>
      <p className="mb-4 text-sm text-muted">
        {area === "solar" ? "Os kits da vitrine do topo da home solar." : "Os produtos da vitrine do topo."} Cada categoria vira uma aba, e
        uma aba pode ter vários destaques: eles aparecem um depois do outro, na ordem desta lista (use ↑↓). Categoria sem destaque
        mostra o {area === "solar" ? "kit" : "produto"} mais novo com foto.
        {showAreaChip && " Kits solares aparecem na home solar; os demais, na home de mobilidade."}
      </p>
      <Card>
        {featured.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted">Nenhum {area === "solar" ? "kit" : "produto"} em destaque.</p>
        ) : (
          <ul>
            {featured.map((f, i) => {
              const p = f.product;
              const cover = sortImages(p?.images)[0]?.storage_path;
              return (
                <li key={f.product_id} className={`flex flex-wrap items-center gap-4 px-4 py-3 ${i > 0 ? "border-t border-line-2" : ""}`}>
                  {canWrite && (
                    <div className="flex gap-1">
                      <form action={moveFeatured.bind(null, f.product_id, "up")}>
                        <button disabled={i === 0} aria-label="Subir" className={arrowCls}>↑</button>
                      </form>
                      <form action={moveFeatured.bind(null, f.product_id, "down")}>
                        <button disabled={i === featured.length - 1} aria-label="Descer" className={arrowCls}>↓</button>
                      </form>
                    </div>
                  )}
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#EEF0F3]">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={publicImageUrl(cover)} alt="" className="max-h-[85%] max-w-[85%] object-contain mix-blend-multiply" />
                    ) : (
                      <span className="text-lg">🖼️</span>
                    )}
                  </span>
                  <div className="min-w-[140px] flex-1">
                    {/* no celular o nome quebra linha em vez de virar "Kit …" */}
                    <b className="block break-words sm:truncate">{p?.name ?? "Produto removido"}</b>
                    <span className="text-xs text-muted">{p?.category?.name ?? "Sem categoria"}</span>
                  </div>
                  {showAreaChip && <Chip tone="info">{areaOf(p?.category) === "solar" ? "☀️ Home solar" : "🛵 Home mobilidade"}</Chip>}
                  {p && !p.active && <Chip tone="neutral">Produto inativo</Chip>}
                  {p && !cover && <Chip tone="warn">Sem foto: não aparece na vitrine</Chip>}
                  <Link href={`/admin/produtos/${f.product_id}`} className={btn("ghost", "sm")}>Ver produto</Link>
                  {canWrite && (
                    <form action={removeFeatured.bind(null, f.product_id)}>
                      <SubmitButton className={btn("default", "sm")}>Remover</SubmitButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {canWrite && (
          <form action={addFeatured} className="flex flex-wrap items-center gap-2 border-t border-line-2 px-4 py-4">
            <select name="product_id" required defaultValue="" className={`${inputCls} w-full sm:max-w-sm`}>
              <option value="" disabled>
                {candidates.length
                  ? `Escolha ${area === "solar" ? "um kit ativo" : "um produto ativo"}…`
                  : `Todos os ${area === "solar" ? "kits ativos" : "produtos ativos"} já estão em destaque`}
              </option>
              {candidates.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <SubmitButton className={`${btn("primary", "sm")} w-full sm:w-auto`}>+ Adicionar aos destaques</SubmitButton>
          </form>
        )}
      </Card>
    </>
  );
}
