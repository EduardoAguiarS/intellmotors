/**
 * Comprime um vídeo no navegador antes de enviar (só roda no cliente), com a biblioteca Mediabunny
 * (WebCodecs, acelerado pelo chip de vídeo do aparelho).
 *
 * - Lado menor limitado a 720 px (vertical vira 720×1280): nítido no celular, leve no 4G.
 * - Vídeo em H.264 ("avc"), o formato que toca em qualquer aparelho, inclusive iPhone.
 * - Som é copiado sem recomprimir quando possível (sem perda e sem depender de codificador de áudio).
 * - MP4 com "fast start": começa a tocar antes de baixar inteiro.
 *
 * Devolve null quando não dá para comprimir (navegador sem suporte, formato estranho, faixa que seria
 * perdida, ou o resultado não ficou menor): quem chamou envia o original.
 */

const SHORT_SIDE = 720;
const VIDEO_BITRATE = 2_500_000; // ~19 MB por minuto de vídeo

export async function compressVideo(file: File, onProgress?: (pct: number) => void): Promise<File | null> {
  if (typeof window === "undefined" || typeof VideoEncoder === "undefined") return null;

  try {
    // carregada só quando precisa (não pesa nas outras telas)
    const { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget, Mp4OutputFormat, Quality } = await import("mediabunny");

    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target: new BufferTarget(),
    });

    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      video: async (track) => {
        const w = await track.getDisplayWidth();
        const h = await track.getDisplayHeight();
        // limita o lado menor a 720 px, sem aumentar vídeo pequeno
        const size = w <= h ? { width: Math.min(w, SHORT_SIDE) } : { height: Math.min(h, SHORT_SIDE) };
        return { ...size, codec: "avc", quality: new Quality({ bitrate: VIDEO_BITRATE }) };
      },
    });

    // alguma faixa (vídeo ou som) seria perdida: melhor enviar o original
    const lost = conversion.discardedTracks.some((d) => d.reason !== "discarded_by_user");
    if (!conversion.isValid || lost) return null;

    conversion.onProgress = (p: number) => onProgress?.(Math.round(p * 100));
    await conversion.execute();

    const buffer = output.target.buffer;
    if (!buffer || buffer.byteLength >= file.size * 0.9) return null; // não compensou

    const base = file.name.replace(/\.[^.]+$/, "") || "video";
    return new File([buffer], `${base}.mp4`, { type: "video/mp4", lastModified: Date.now() });
  } catch (e) {
    console.warn("Compressão de vídeo indisponível; enviando o original.", e);
    return null;
  }
}

/** O navegador consegue comprimir vídeo? */
export function canCompressVideo() {
  return typeof window !== "undefined" && typeof VideoEncoder !== "undefined";
}

/** Com compressão, aceita o arquivo original grande do celular; o limite de envio vale para o resultado. */
const MAX_ORIGINAL_VIDEO_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

/**
 * Prepara o vídeo para enviar: comprime quando o navegador permite; se não der, usa o original
 * (desde que caiba no limite). `onStatus` recebe o texto de progresso para mostrar na tela.
 */
export async function prepareVideo(
  file: File,
  onStatus: (text: string) => void
): Promise<{ ok: true; file: File; before: number } | { ok: false; error: string }> {
  const { MAX_VIDEO_BYTES, MAX_VIDEO_LABEL, isVideoFile, mbText } = await import("@/lib/media");
  if (!isVideoFile(file)) return { ok: false, error: "Envie um vídeo MP4, MOV ou WebM." };

  const can = canCompressVideo();
  if (file.size > (can ? MAX_ORIGINAL_VIDEO_BYTES : MAX_VIDEO_BYTES)) {
    return {
      ok: false,
      error: can
        ? `O vídeo tem ${mbText(file.size)}; o máximo é 2 GB.`
        : `O vídeo tem ${mbText(file.size)}; o limite é ${MAX_VIDEO_LABEL}. Use o Chrome ou o Edge no computador para que ele seja otimizado automaticamente.`,
    };
  }

  let final = file;
  if (can) {
    onStatus("Otimizando vídeo… 0%");
    const small = await compressVideo(file, (p) => onStatus(`Otimizando vídeo… ${p}%`));
    if (small) final = small;
  }
  if (final.size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      error: `Mesmo otimizado, o vídeo ficou com ${mbText(final.size)} (limite ${MAX_VIDEO_LABEL}). Encurte o vídeo e tente de novo.`,
    };
  }
  return { ok: true, file: final, before: file.size };
}
