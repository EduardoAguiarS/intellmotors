import { ImageResponse } from "next/og";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { cheapestVariant, effectivePrice, bannerImageUrl, publicImageUrl, sortImages, type VariantRow } from "@/lib/products";
import { brl } from "@/lib/format";
import { STORE, siteUrl } from "@/lib/store";
import { LOGO } from "@/components/brand";

/*
 * Prévia do link do produto (WhatsApp, Instagram, Facebook): foto, nome, preço e,
 * se for "Escolha do Binho", o selo dourado com a foto dele.
 * As fotos são WebP; o gerador de imagem só lê PNG/JPEG, então o sharp converte antes.
 */

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `Produto ${STORE.name}`;

type Row = {
  name: string;
  brand: string | null;
  binho_pick: boolean | null;
  variants: VariantRow[];
  images: { storage_path: string; sort_order: number | null; variant_id: string | null }[];
};

/** raio da marca em SVG (sem depender de emoji) */
function Bolt({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z" fill={color} stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

async function pngDataUri(url: string, w: number, h: number, fit: "inside" | "cover") {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const png = await sharp(Buffer.from(await r.arrayBuffer()))
      .resize(w, h, { fit, withoutEnlargement: fit === "inside" })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });

  const [{ data }, { data: owner }] = await Promise.all([
    supabase
      .from("products")
      .select(
        "name, brand, binho_pick, variants:product_variants(id, name, sku, price_cents, promo_price_cents, stock, reserved, min_stock, active), images:product_images(storage_path, sort_order, variant_id)"
      )
      .eq("slug", slug)
      .eq("active", true)
      .maybeSingle(),
    supabase.from("store_settings").select("owner_name, owner_photo_path").eq("id", 1).maybeSingle(),
  ]);
  const p = data as unknown as Row | null;

  const v = p ? cheapestVariant(p.variants) : null;
  const price = v && effectivePrice(v) > 0 ? effectivePrice(v) : null; // preço 0 = "a definir" (0078): sem preço na prévia
  const cover = p ? sortImages(p.images.filter((i) => !i.variant_id))[0] ?? sortImages(p.images)[0] : null;
  const [photo, ownerPhoto, logo] = await Promise.all([
    cover ? pngDataUri(publicImageUrl(cover.storage_path), 900, 900, "inside") : null,
    p?.binho_pick && owner?.owner_photo_path ? pngDataUri(bannerImageUrl(owner.owner_photo_path), 240, 240, "cover") : null,
    // logo Intellsolar Motors (se não carregar, cai no nome escrito)
    pngDataUri(new URL(LOGO.src, siteUrl()).toString(), 460, 190, "inside"),
  ]);
  const ownerName = owner?.owner_name || "Binho";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#F5F5F7", padding: 36, fontFamily: "sans-serif" }}>
        {/* foto do produto */}
        <div
          style={{
            width: 558,
            height: 558,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#FFFFFF",
            borderRadius: 40,
          }}
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" style={{ maxWidth: 480, maxHeight: 480, objectFit: "contain" }} />
          ) : (
            <Bolt size={200} color="#D5D8DE" />
          )}
        </div>

        {/* texto */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", paddingLeft: 48, paddingTop: 10 }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" width={202} height={84} style={{ width: 202, height: 84 }} />
          ) : (
            <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: "#00A6F8" }}>
              INTELL<span style={{ color: "#FC7A00", marginLeft: 10 }}>Solar &amp; Motors</span>
            </div>
          )}

          {p?.brand && <div style={{ marginTop: 44, fontSize: 26, color: "#86868B", display: "flex" }}>{p.brand}</div>}
          <div
            style={{
              marginTop: p?.brand ? 8 : 44,
              fontSize: 50,
              fontWeight: 800,
              lineHeight: 1.08,
              color: "#1D1D1F",
              display: "flex",
              maxHeight: 165,
              overflow: "hidden",
            }}
          >
            {p?.name ?? "Mobilidade elétrica"}
          </div>

          {price !== null && (
            <div style={{ marginTop: 26, display: "flex", flexDirection: "column" }}>
              {v?.promo_price_cents ? (
                <div style={{ fontSize: 26, color: "#86868B", textDecoration: "line-through", display: "flex" }}>{brl(v.price_cents)}</div>
              ) : null}
              <div style={{ fontSize: 58, fontWeight: 800, color: "#1D1D1F", display: "flex" }}>{brl(price)}</div>
            </div>
          )}

          {/* selo "Escolha do Binho" */}
          {p?.binho_pick && (
            <div style={{ marginTop: "auto", display: "flex", alignItems: "center" }}>
              <div
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: 56,
                  background: "linear-gradient(135deg, #FFE68C 0%, #F6BE3E 45%, #D58A0E 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    width: 92,
                    height: 92,
                    borderRadius: 46,
                    border: "5px solid #8C5508",
                    background: "#F6EBCF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    fontSize: 40,
                    fontWeight: 800,
                    color: "#9A5E0A",
                  }}
                >
                  {ownerPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ownerPhoto} alt="" style={{ width: 82, height: 82, borderRadius: 41, objectFit: "cover" }} />
                  ) : (
                    ownerName.slice(0, 1).toUpperCase()
                  )}
                </div>
              </div>
              <div style={{ marginLeft: 18, display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 2, color: "#8C5508", display: "flex" }}>ESCOLHA DO {ownerName.toUpperCase()}</div>
                <div style={{ fontSize: 22, color: "#6E6E73", display: "flex" }}>Recomendado por quem entende</div>
              </div>
            </div>
          )}
        </div>
      </div>
    ),
    size
  );
}
