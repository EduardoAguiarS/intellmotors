/**
 * Reduz uma foto no navegador antes de enviar (só roda no cliente).
 *
 * - Lado maior limitado a `maxSize` px (padrão 1600: nítido na página do produto, leve no celular).
 * - Sai em WebP. Navegador que não gera WebP (Safari antigo) sai em JPEG, com fundo branco
 *   para PNG recortado não ficar com fundo preto.
 * - Respeita a rotação da foto do celular (EXIF).
 * - Se a "redução" ficar maior que o original e o original já estiver no tamanho, mantém o original.
 */
export async function compressImage(
  file: File,
  { maxSize = 1600, quality = 0.82 }: { maxSize?: number; quality?: number } = {}
): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.type === "image/svg+xml") return file;

  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file; // formato que o navegador não abre (ex.: HEIC no Windows): envia como está
  }

  const scale = Math.min(1, maxSize / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bmp.close();
    return file;
  }
  ctx.imageSmoothingQuality = "high";

  const toBlob = (type: string) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, quality));

  ctx.drawImage(bmp, 0, 0, w, h);
  let blob = await toBlob("image/webp");
  let ext = "webp";
  if (!blob || blob.type !== "image/webp") {
    // sem WebP: JPEG com fundo branco (JPEG não tem transparência)
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    blob = await toBlob("image/jpeg");
    ext = "jpg";
  }
  bmp.close();
  if (!blob) return file;

  if (blob.size >= file.size && scale === 1) return file;
  const base = file.name.replace(/\.[^.]+$/, "") || "foto";
  return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: Date.now() });
}

/** Extensão segura a partir do nome do arquivo. */
export function extOf(file: File) {
  return (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
}

/** Antes de reduzir, aceita fotos grandes (celular gera 8–15 MB); o limite de 5 MB vale para o resultado. */
export const MAX_ORIGINAL_BYTES = 30 * 1024 * 1024;
