import type { ReactNode } from "react";

/*
 * Classes no padrão do protótipo v3.
 * Cor do painel: AZUL do logo (a loja usa o laranja para compra). Ver o comentário da paleta em globals.css.
 */
export const inputCls =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/60 focus:border-blue focus:ring-4 focus:ring-blue/15 disabled:bg-line-2 disabled:text-muted";

const variants = {
  default: "border-line bg-white text-ink hover:border-[#d9dce3] hover:shadow-md",
  primary: "border-blue-600 bg-blue-600 text-white shadow-[0_8px_20px_-8px_rgba(0,136,199,.7)] hover:border-blue-700 hover:bg-blue-700",
  dark: "border-ink bg-ink text-white hover:bg-[#262a33]",
  soft: "border-blue-100 bg-blue-50 text-blue-700 hover:bg-blue-100",
  danger: "border-[#f5c2c4] bg-white text-red hover:bg-red/5",
  ghost: "border-transparent bg-transparent text-ink-2 hover:bg-line-2",
};

export function btn(variant: keyof typeof variants = "default", size: "sm" | "md" | "lg" = "md") {
  // no celular os botões pequenos ganham altura mínima de 40 px (área de toque confortável); no computador ficam compactos
  const s =
    size === "sm"
      ? "min-h-10 px-3.5 py-2 text-[13px] lg:min-h-0 lg:px-3 lg:py-1.5"
      : size === "lg"
        ? "px-6 py-3 text-[15px]"
        : "min-h-11 px-4 py-2 text-sm lg:min-h-0";
  return `inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${s} ${variants[variant]}`;
}

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={`rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(15,17,21,.04)] ${className}`}>{children}</div>
  );
}

export function PageHeader({ title, desc, actions }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
        {desc && <p className="mt-1 text-sm text-muted">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, desc, first, children }: { title: string; desc?: string; first?: boolean; children: ReactNode }) {
  return (
    <section className={first ? "" : "mt-6 border-t border-line-2 pt-6"}>
      <h2 className="font-display text-[15px] font-semibold">{title}</h2>
      {desc && <p className="mt-0.5 text-[13px] text-muted">{desc}</p>}
      {children}
    </section>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <span className="mt-1.5 flex gap-1.5 text-xs font-normal text-muted">
      <span aria-hidden>💡</span>
      <span>{children}</span>
    </span>
  );
}

/** Label + controle + dica. O input vai como children (fica associado ao label). */
export function Field({
  label, hint, required, compact, children,
}: { label: string; hint?: ReactNode; required?: boolean; compact?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className={`mb-1.5 block text-[13px] font-semibold text-ink-2 ${compact ? "" : "mt-3.5"}`}>
        {label}
        {required && <span className="text-red"> *</span>}
      </span>
      {children}
      {hint && <Hint>{hint}</Hint>}
    </label>
  );
}

export function Toggle({ name, defaultChecked, label, hint }: { name: string; defaultChecked?: boolean; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="relative mt-0.5 h-6 w-[42px] shrink-0 rounded-full bg-[#d7dae0] transition peer-checked:bg-green peer-focus-visible:ring-4 peer-focus-visible:ring-blue/25 after:absolute after:left-[3px] after:top-[3px] after:h-[18px] after:w-[18px] after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-[18px]" />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

const tones = {
  ok: "bg-green/10 text-green",
  bad: "bg-red/10 text-red",
  warn: "bg-amber/10 text-amber",
  info: "bg-blue-50 text-blue-700",
  brand: "bg-brand-50 text-brand-700",
  dark: "bg-ink text-white",
  neutral: "bg-line-2 text-ink-2",
};
export type Tone = keyof typeof tones;

export function Chip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

/** Aviso depois de salvar (09/12/2026): flutua no topo, sem empurrar a página; o de sucesso some sozinho. */
export function Flash({ ok, erro }: { ok?: string; erro?: string }) {
  if (!ok && !erro) return null;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[90] flex justify-center px-4 pt-[env(safe-area-inset-top)]">
      <style>{"@keyframes flashOut{0%,82%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-10px);visibility:hidden}}"}</style>
      <div
        className={`pointer-events-auto flex max-w-xl gap-2.5 rounded-2xl px-4 py-3 text-sm shadow-lg ring-1 ${
          erro ? "bg-[#fdecec] text-[#7a1f23] ring-red/20" : "bg-[#e9f7ef] text-[#0f5132] ring-green/20 motion-safe:animate-[flashOut_6s_ease_forwards]"
        }`}
      >
        <span aria-hidden>{erro ? "⚠️" : "✔"}</span>
        <span>{erro ?? ok}</span>
      </div>
    </div>
  );
}
