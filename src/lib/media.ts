/**
 * Vídeos (produto e janela da home). Diferente das fotos, vídeo não é reduzido no navegador:
 * sobe como está, então o limite de tamanho é o que segura o peso.
 * 100 MB exige o Supabase Pro com o "Global file size limit" (Storage → Settings) em 100 MB ou mais;
 * no plano gratuito o Supabase recusa acima de 50 MB.
 */
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const MAX_VIDEO_LABEL = "100 MB";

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

/** Erro de envio em português; o de tamanho explica onde aumentar o limite. */
export function uploadErrorText(message: string) {
  if (/maximum allowed size|too large|payload|413/i.test(message))
    return "O Supabase recusou o arquivo pelo tamanho. Aumente o limite em Supabase → Storage → Settings (precisa do plano Pro para passar de 50 MB).";
  return `Falha ao enviar: ${message}`;
}

export const mbText = (b: number) => `${(b / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
