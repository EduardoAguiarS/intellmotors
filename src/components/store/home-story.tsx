"use client";
import { useEffect, useRef, useState, type FormEvent, type TouchEvent } from "react";
import Link from "next/link";
import { waLink } from "@/lib/store";
import { OwnerSeal } from "./owner-seal";

export type StoryData = {
  version: string; // muda a cada salvar no painel: aparece de novo
  type: "image" | "video";
  src: string;
  ctaText: string | null;
  ctaLink: string | null;
  allowReply: boolean;
  ownerName: string;
  ownerPhoto: string | null;
};

const IMAGE_SECONDS = 8;
const REACTIONS = ["🔥", "😍", "👏", "🛴"];

/**
 * Janela de abertura da home no formato story/reels.
 * - Aparece uma vez por sessão do navegador (sessionStorage); voltar para a home não reabre.
 * - Barra de progresso no topo; segurar o dedo (ou o clique) pausa, como no Instagram.
 * - Vídeo começa sem som, com botão de som.
 * - Reações sobem flutuando e preparam a resposta; "Enviar" abre o WhatsApp da loja com a mensagem.
 * - Fecha no X, no fundo escuro, com Esc ou arrastando para baixo no celular.
 */
export function HomeStory({ story }: { story: StoryData }) {
  const key = `im-story-${story.version}`;
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0); // vídeo: 0..1
  const [reply, setReply] = useState("");
  const [bursts, setBursts] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const touchY = useRef<number | null>(null);

  useEffect(() => {
    if (sessionStorage.getItem(key)) return;
    const t = setTimeout(() => {
      setOpen(true);
      sessionStorage.setItem(key, "1"); // já conta como visto: voltar para a home não reabre
    }, 700);
    return () => clearTimeout(t);
  }, [key]);

  // trava a rolagem da página e fecha com Esc
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // pausa/continua o vídeo junto com o "segurar"
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (paused) v.pause();
    else void v.play().catch(() => {});
  }, [paused]);

  if (!open) return null;

  const close = () => setOpen(false);
  const hold = (on: boolean) => setPaused(on);

  const react = (emoji: string) => {
    const id = Date.now() + Math.random();
    setBursts((b) => [...b, { id, emoji, x: 20 + Math.random() * 60 }]);
    setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 1300);
    setReply((r) => (r.includes(emoji) ? r : `${r}${emoji}`));
    input.current?.focus({ preventScroll: true });
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    const text = reply.trim();
    if (!text) return input.current?.focus();
    window.open(waLink(`Vi o story do site: ${text}`), "_blank", "noopener");
    setReply("");
    close();
  };

  const onTouchStart = (e: TouchEvent) => {
    touchY.current = e.touches[0].clientY;
    hold(true);
  };
  const onTouchEnd = (e: TouchEvent) => {
    hold(false);
    const start = touchY.current;
    touchY.current = null;
    if (start !== null && e.changedTouches[0].clientY - start > 90) close(); // arrastou para baixo
  };

  const external = story.ctaLink ? /^https?:\/\//.test(story.ctaLink) : false;
  const ctaCls =
    "pointer-events-auto flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-[15px] font-semibold text-[#14161A] transition hover:bg-brand";

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm motion-safe:animate-[loaderIn_.25s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label="Novidade da loja"
      onClick={close}
    >
      <div
        className="relative aspect-[9/16] h-[min(88vh,820px)] max-w-full overflow-hidden rounded-[26px] bg-[#14161A] shadow-2xl motion-safe:animate-[heroIn_.35s_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* mídia (segurar pausa) */}
        <div
          className="absolute inset-0 select-none"
          onMouseDown={() => hold(true)}
          onMouseUp={() => hold(false)}
          onMouseLeave={() => hold(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {story.type === "video" ? (
            <video
              ref={video}
              src={story.src}
              autoPlay
              muted={muted}
              loop
              playsInline
              className="h-full w-full object-cover"
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration) setProgress(v.currentTime / v.duration);
              }}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={story.src} alt="" draggable={false} className="h-full w-full object-cover" />
          )}
          {/* sombras para o texto ler bem */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/70 to-transparent" />
        </div>

        {/* topo: progresso, quem postou, som e fechar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 p-3">
          <div className="h-[3px] overflow-hidden rounded-full bg-white/30">
            {story.type === "video" ? (
              <div className="h-full bg-white transition-[width] duration-300 ease-linear" style={{ width: `${progress * 100}%` }} />
            ) : (
              <div
                className="h-full bg-white"
                style={{
                  animation: `storyBar ${IMAGE_SECONDS}s linear forwards`,
                  animationPlayState: paused ? "paused" : "running",
                }}
              />
            )}
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <OwnerSeal photo={story.ownerPhoto} name={story.ownerName} size={38} detailed={false} />
            <div className="min-w-0 flex-1 leading-tight text-white">
              <b className="block text-[14px]">{story.ownerName}</b>
              <span className="text-[12px] text-white/70">Intell Motors</span>
            </div>
            {story.type === "video" && (
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Ligar o som" : "Desligar o som"}
                className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-[16px] text-white backdrop-blur"
              >
                {muted ? "🔇" : "🔊"}
              </button>
            )}
            <button
              type="button"
              onClick={close}
              aria-label="Fechar"
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-[22px] leading-none text-white backdrop-blur"
            >
              ×
            </button>
          </div>
        </div>

        {/* reações subindo */}
        {bursts.map((b) => (
          <span
            key={b.id}
            className="pointer-events-none absolute bottom-24 text-[42px] motion-safe:animate-[storyFloat_1.3s_ease-out_forwards]"
            style={{ left: `${b.x}%` }}
          >
            {b.emoji}
          </span>
        ))}

        {/* rodapé: botão, reações e responder */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-3 p-4">
          {story.ctaText && story.ctaLink && (
            external ? (
              <a href={story.ctaLink} target="_blank" rel="noopener" onClick={close} className={ctaCls}>
                {story.ctaText} →
              </a>
            ) : (
              <Link href={story.ctaLink} onClick={close} className={ctaCls}>
                {story.ctaText} →
              </Link>
            )
          )}

          {story.allowReply && (
            <>
              <div className="pointer-events-auto flex justify-center gap-2">
                {REACTIONS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => react(e)}
                    aria-label={`Reagir com ${e}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-[22px] backdrop-blur transition hover:scale-110 active:scale-95"
                  >
                    {e}
                  </button>
                ))}
              </div>
              <form onSubmit={send} className="pointer-events-auto flex items-center gap-2">
                <input
                  ref={input}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onFocus={() => hold(true)}
                  onBlur={() => hold(false)}
                  placeholder={`Responder ao ${story.ownerName}…`}
                  className="h-11 min-w-0 flex-1 rounded-full border border-white/40 bg-black/25 px-4 text-[14px] text-white outline-none backdrop-blur placeholder:text-white/70 focus:border-white"
                />
                <button
                  type="submit"
                  className="h-11 shrink-0 rounded-full bg-[#25D366] px-4 text-[14px] font-semibold text-white transition hover:bg-[#1DA851]"
                >
                  Enviar
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
