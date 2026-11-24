"use client";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent, type TouchEvent } from "react";
import Link from "next/link";
import { STORE, waLink } from "@/lib/store";
import { OwnerSeal } from "./owner-seal";
import { useSiteContact } from "./site-contact";

export type StoryData = {
  version: string; // muda a cada salvar no painel: aparece de novo
  type: "image" | "video";
  src: string;
  ctaText: string | null;
  ctaLink: string | null;
  allowReply: boolean;
  instagramUrl?: string | null;
  ownerName: string;
  ownerPhoto: string | null;
};

const IMAGE_SECONDS = 8;
const NUDGE_BEFORE_END = 4; // segundos antes do fim em que o botão chacoalha
const SPEEDS = [1, 1.5, 2];
const REACTIONS = ["🔥", "😍", "👏", "🛴"];

function InstagramIcon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * Janela de abertura da home no formato story/reels.
 * - Uma vez por sessão do navegador; voltar para a home não reabre.
 * - Vídeo tenta começar COM som. Se o navegador bloquear (regra dos navegadores para vídeo que
 *   abre sozinho), começa mudo com o aviso "Toque para ativar o som"; o primeiro toque liga o som.
 * - Barra de progresso (clicável para pular), segurar pausa, voltar 5 s e velocidade 1x/1,5x/2x.
 * - O botão do link chacoalha (e o celular vibra, onde houver suporte) perto do fim.
 * - "Ver no Instagram" abre o post em nova guia.
 * - Reações sobem flutuando e preparam a resposta; "Enviar" abre o WhatsApp da loja.
 */
export function HomeStory({ story }: { story: StoryData }) {
  const key = `im-story-${story.version}`;
  const isVideo = story.type === "video";
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0); // vídeo: 0..1
  const [nudge, setNudge] = useState(0); // >0 = chacoalhando (o número reinicia a animação)
  const [reply, setReply] = useState("");
  const [bursts, setBursts] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const touchY = useRef<number | null>(null);
  const nudgedThisLoop = useRef(false);
  const hasCta = !!(story.ctaText && story.ctaLink);
  const contact = useSiteContact(); // a resposta vai para o WhatsApp da loja que o site está mostrando

  // abre uma vez por sessão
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

  // vídeo: tenta com som; se o navegador bloquear, toca mudo e pede um toque
  useEffect(() => {
    if (!open || !isVideo) return;
    const v = video.current;
    if (!v) return;
    v.muted = false;
    v.play()
      .then(() => setMuted(false))
      .catch(() => {
        v.muted = true;
        setMuted(true);
        setSoundBlocked(true);
        void v.play().catch(() => {});
      });
  }, [open, isVideo]);

  // imagem: chacoalha o botão perto do fim da barra
  useEffect(() => {
    if (!open || isVideo || !hasCta) return;
    const t = setTimeout(() => triggerNudge(), (IMAGE_SECONDS - NUDGE_BEFORE_END) * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isVideo, hasCta]);

  if (!open) return null;

  const close = () => {
    video.current?.pause();
    setOpen(false);
  };

  function triggerNudge() {
    setNudge((n) => n + 1);
    try {
      navigator.vibrate?.([70, 50, 70]); // só funciona em celulares com suporte (Android)
    } catch {
      /* sem vibração */
    }
  }

  function hold(on: boolean) {
    setPaused(on);
    const v = video.current;
    if (!v) return;
    if (on) v.pause();
    else void v.play().catch(() => {});
  }

  function unmute() {
    const v = video.current;
    if (!v) return;
    v.muted = false;
    setMuted(false);
    setSoundBlocked(false);
    void v.play().catch(() => {});
  }

  function toggleMute() {
    const v = video.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    setSoundBlocked(false);
  }

  function back5() {
    const v = video.current;
    if (v) v.currentTime = Math.max(0, v.currentTime - 5);
  }

  function cycleSpeed() {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (video.current) video.current.playbackRate = next;
  }

  function seek(e: ReactMouseEvent<HTMLDivElement>) {
    const v = video.current;
    if (!v || !v.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    v.currentTime = ((e.clientX - r.left) / r.width) * v.duration;
  }

  function onTime(v: HTMLVideoElement) {
    if (!v.duration) return;
    setProgress(v.currentTime / v.duration);
    const left = v.duration - v.currentTime;
    if (v.currentTime < 1) {
      // recomeçou (loop): pode chamar atenção de novo no fim
      nudgedThisLoop.current = false;
    } else if (hasCta && !nudgedThisLoop.current && left <= NUDGE_BEFORE_END) {
      nudgedThisLoop.current = true;
      triggerNudge();
    }
  }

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
    window.open(waLink(`Vi o story do site: ${text}`, contact?.whatsapp), "_blank", "noopener");
    setReply("");
    close();
  };

  const release = () => {
    hold(false);
    if (soundBlocked) unmute(); // primeiro toque no vídeo liga o som
  };
  const onTouchStart = (e: TouchEvent) => {
    touchY.current = e.touches[0].clientY;
    hold(true);
  };
  const onTouchEnd = (e: TouchEvent) => {
    release();
    const start = touchY.current;
    touchY.current = null;
    if (start !== null && e.changedTouches[0].clientY - start > 90) close(); // arrastou para baixo
  };

  const external = story.ctaLink ? /^https?:\/\//.test(story.ctaLink) : false;
  const ctaCls = `pointer-events-auto flex w-full items-center justify-center gap-2 rounded-full py-3 text-[15px] font-semibold transition ${
    nudge ? "bg-brand text-on-brand ring-4 ring-brand/40" : "bg-white text-[#14161A] hover:bg-brand hover:text-on-brand"
  }`;
  const ctaAnim = nudge ? { animation: "ctaShake .9s ease-in-out 2" } : undefined;
  const pill =
    "pointer-events-auto flex h-9 min-w-9 items-center justify-center rounded-full bg-black/35 px-2.5 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-black/55";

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
        {/* mídia (segurar pausa; o primeiro toque liga o som se estava bloqueado) */}
        <div
          className="absolute inset-0 select-none"
          onMouseDown={() => hold(true)}
          onMouseUp={release}
          onMouseLeave={() => paused && hold(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {isVideo ? (
            <video
              ref={video}
              src={story.src}
              loop
              playsInline
              preload="auto"
              className="h-full w-full object-cover"
              onTimeUpdate={(e) => onTime(e.currentTarget)}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={story.src} alt="" draggable={false} className="h-full w-full object-cover" />
          )}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/60 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/75 to-transparent" />
        </div>

        {/* topo: progresso, quem postou, controles e fechar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 p-3">
          {/* a faixa de toque (py) é maior que a barra, para ser fácil acertar no celular */}
          <div
            className={`-my-1.5 py-1.5 ${isVideo ? "pointer-events-auto cursor-pointer" : ""}`}
            onClick={isVideo ? seek : undefined}
            title={isVideo ? "Toque para pular" : undefined}
          >
            <div className="h-[3px] overflow-hidden rounded-full bg-white/30">
              {isVideo ? (
                <div className="h-full bg-white transition-[width] duration-300 ease-linear" style={{ width: `${progress * 100}%` }} />
              ) : (
                <div
                  className="h-full bg-white"
                  style={{ animation: `storyBar ${IMAGE_SECONDS}s linear forwards`, animationPlayState: paused ? "paused" : "running" }}
                />
              )}
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <OwnerSeal photo={story.ownerPhoto} name={story.ownerName} size={38} detailed={false} />
            <div className="min-w-0 flex-1 leading-tight text-white">
              <b className="block text-[14px]">{story.ownerName}</b>
              <span className="text-[12px] text-white/70">{STORE.name}</span>
            </div>
            {isVideo && (
              <>
                <button type="button" onClick={back5} aria-label="Voltar 5 segundos" title="Voltar 5 segundos" className={pill}>
                  ↺ 5s
                </button>
                <button type="button" onClick={cycleSpeed} aria-label="Velocidade" title="Velocidade" className={pill}>
                  {speed.toLocaleString("pt-BR")}x
                </button>
                <button type="button" onClick={toggleMute} aria-label={muted ? "Ligar o som" : "Desligar o som"} className={pill}>
                  {muted ? "🔇" : "🔊"}
                </button>
              </>
            )}
            <button type="button" onClick={close} aria-label="Fechar" className={`${pill} text-[22px] leading-none`}>
              ×
            </button>
          </div>

          {/* navegador bloqueou o som: convite para tocar */}
          {soundBlocked && (
            <button
              type="button"
              onClick={unmute}
              className="pointer-events-auto mx-auto mt-4 flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[#14161A] shadow-lg motion-safe:animate-pulse"
            >
              🔊 Toque para ativar o som
            </button>
          )}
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

        {/* rodapé: Instagram, botão do link, reações e responder */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-3 p-4">
          {story.instagramUrl && (
            <a
              href={story.instagramUrl}
              target="_blank"
              rel="noopener"
              className="pointer-events-auto mx-auto flex w-fit items-center gap-2 rounded-full bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] px-4 py-2 text-[13px] font-semibold text-white shadow-lg transition hover:brightness-110"
            >
              <span className="text-[15px]">
                <InstagramIcon />
              </span>
              Ver no Instagram ↗
            </a>
          )}

          {hasCta &&
            (external ? (
              <a key={nudge} href={story.ctaLink!} target="_blank" rel="noopener" onClick={close} className={ctaCls} style={ctaAnim}>
                {story.ctaText} →
              </a>
            ) : (
              <Link key={nudge} href={story.ctaLink!} onClick={close} className={ctaCls} style={ctaAnim}>
                {story.ctaText} →
              </Link>
            ))}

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
