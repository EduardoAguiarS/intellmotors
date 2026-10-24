/**
 * Vídeos (produto e janela da home). Diferente das fotos, vídeo não é reduzido no navegador:
 * sobe como está, então o limite de tamanho é o que segura o peso.
 * 50 MB é o limite de arquivo do Supabase no plano gratuito.
 */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

export function isVideoFile(f: File) {
  return VIDEO_TYPES.includes(f.type) || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
}

export function videoExt(f: File) {
  const e = (f.name.split(".").pop() || "").toLowerCase();
  return ["mp4", "mov", "webm", "m4v"].includes(e) ? e : "mp4";
}

export function videoContentType(f: File) {
  if (f.type) return f.type;
  const e = videoExt(f);
  return e === "webm" ? "video/webm" : e === "mov" ? "video/quicktime" : "video/mp4";
}

export const mbText = (b: number) => `${(b / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
