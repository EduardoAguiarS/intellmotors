import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/*
 * Prévia padrão ao compartilhar o site (WhatsApp, Instagram, Facebook): logo + o que a loja vende (08/12/2026).
 * Produtos têm prévia própria (produto/[slug]/opengraph-image.tsx). Trocou o logo em public/brand? A prévia acompanha.
 */
export const runtime = "nodejs";
export const alt = "Intell Solar & Motors: energia solar e mobilidade elétrica";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage() {
  const logo = await readFile(join(process.cwd(), "public/brand/intellsolar.png"));
  // tamanho do PNG (cabeçalho IHDR) para manter a proporção do logo
  const w = logo.readUInt32BE(16);
  const h = logo.readUInt32BE(20);
  const height = 170;
  const width = Math.round((height * w) / h);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #0b1220 0%, #12304a 100%)",
          color: "white",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada no servidor */}
        <img src={`data:image/png;base64,${logo.toString("base64")}`} width={width} height={height} alt="" />
        <div style={{ marginTop: 44, fontSize: 56, fontWeight: 700, letterSpacing: -1 }}>Energia solar e mobilidade elétrica</div>
        <div style={{ marginTop: 14, fontSize: 30, color: "#ffb547" }}>Bicicletas, scooters, triciclos e kits solares · Presidente Venceslau e região</div>
      </div>
    ),
    size
  );
}
