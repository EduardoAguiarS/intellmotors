import sharp from "sharp";
import { LOGO } from "@/components/brand";

/*
 * Ícone do app do painel (tela inicial do celular), gerado a partir da logo.
 * Recorta só o SOL da logo (o texto "INTELL Solar & Motors" fica ilegível num ícone pequeno)
 * e centraliza num quadrado branco.
 *
 *   /pwa/app-icon?size=192             Android (normal)
 *   /pwa/app-icon?size=512             Android (normal, grande)
 *   /pwa/app-icon?size=512&maskable=1  Android "adaptável": o sistema corta em círculo/gota,
 *                                      então o sol fica menor, dentro da área segura
 *   /pwa/app-icon?size=180             iPhone (apple-touch-icon; o iPhone arredonda sozinho)
 *   /pwa/app-icon?size=96&badge=1      Android, barra de status das notificações: sol em branco, fundo transparente
 *
 * Trocou a logo? O ícone acompanha: o recorte do sol é calculado pela imagem, não por medidas fixas.
 */

export const runtime = "nodejs";

const ALLOWED = new Set([96, 180, 192, 512]);

/** Onde está o sol: da 1ª coluna com desenho até a 1ª coluna vazia depois do sol (antes do texto). */
async function sunBox(png: Buffer) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const alphaAt = (x: number, y: number) => data[(y * width + x) * channels + 3];
  const colHas = (x: number) => {
    for (let y = 0; y < height; y += 2) if (alphaAt(x, y) > 24) return true;
    return false;
  };

  let left = 0;
  while (left < width && !colHas(left)) left++;
  // o sol ocupa mais ou menos o primeiro terço; procura a faixa vazia que o separa do texto
  let right = Math.max(left + 1, Math.floor(width * 0.25));
  while (right < width && colHas(right)) right++;

  let top = 0;
  let bottom = height - 1;
  const rowHas = (y: number) => {
    for (let x = left; x < right; x += 2) if (alphaAt(x, y) > 24) return true;
    return false;
  };
  while (top < bottom && !rowHas(top)) top++;
  while (bottom > top && !rowHas(bottom)) bottom--;

  return { left, top, width: right - left, height: bottom - top + 1 };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const size = Number(url.searchParams.get("size") ?? 512);
  if (!ALLOWED.has(size)) return new Response("tamanho inválido", { status: 400 });
  const maskable = url.searchParams.get("maskable") === "1";
  const badge = url.searchParams.get("badge") === "1";

  const res = await fetch(new URL(LOGO.src, url.origin));
  if (!res.ok) return new Response("logo não encontrada", { status: 502 });
  const logo = Buffer.from(await res.arrayBuffer());

  const box = await sunBox(logo);
  // área do sol dentro do ícone: menor no "maskable" (o Android corta as bordas)
  const inner = Math.round(size * (maskable ? 0.58 : 0.8));
  const sun = await sharp(logo)
    .extract(box)
    .resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const icon = badge
    ? // silhueta: branco onde o sol tem desenho, transparente no resto (o Android pinta a barra assim)
      await sharp({ create: { width: inner, height: inner, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } })
        .composite([{ input: sun, blend: "dest-in" }])
        .extend({
          top: Math.floor((size - inner) / 2),
          bottom: Math.ceil((size - inner) / 2),
          left: Math.floor((size - inner) / 2),
          right: Math.ceil((size - inner) / 2),
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer()
    : await sharp({
        create: { width: size, height: size, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
      })
        .composite([{ input: sun, gravity: "center" }])
        .png()
        .toBuffer();

  return new Response(new Uint8Array(icon), {
    headers: {
      "Content-Type": "image/png",
      // um dia no navegador, uma semana na CDN da Vercel
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
    },
  });
}
