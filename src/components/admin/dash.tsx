import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Peças do visual novo do painel (08/12/2026, referência aprovada): cartão de indicador com variação e minigráfico,
 * gráfico de área, barra de progresso e cartão de seção. Componentes de servidor, SVG sem biblioteca.
 * Cores da Intell: azul do "INTELL" (Mobilidade) e laranja do sol (Energia solar).
 */
export const DASH_COLORS = { blue: "var(--color-blue-600)", orange: "#f28a00", red: "var(--color-red)", green: "var(--color-green)" } as const;

export type BadgeTone = "up" | "down" | "warn" | "info" | "neutral";
const BADGE: Record<BadgeTone, string> = {
  up: "bg-green/10 text-[#0f5132]",
  down: "bg-red/10 text-[#7a1f23]",
  warn: "bg-amber/10 text-[#6b4300]",
  info: "bg-blue-50 text-blue-800",
  neutral: "bg-bg text-muted",
};

/** Variação em % entre dois valores (null quando não há base). */
export const deltaPct = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);

/** Selo de variação: "+18% vs mês passado" em verde ou vermelho. */
export function deltaBadge(cur: number, prev: number, vs: string): { text: string; tone: BadgeTone } {
  const d = deltaPct(cur, prev);
  if (d == null) return { text: cur ? `novo · ${vs}` : `— ${vs}`, tone: "neutral" };
  return { text: `${d > 0 ? "+" : ""}${d}% ${vs}`, tone: d > 0 ? "up" : d < 0 ? "down" : "neutral" };
}

export function Sparkline({ points, color = DASH_COLORS.blue }: { points: number[]; color?: string }) {
  if (points.length < 2) return <div className="mt-1 h-7" />;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const d = points
    .map((v, i) => `${i ? "L" : "M"}${((i / (points.length - 1)) * 120).toFixed(1)} ${(25 - ((v - min) / span) * 22).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox="0 0 120 28" preserveAspectRatio="none" className="mt-1 h-7 w-full" aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function KpiCard({
  icon, label, value, badge, sub, spark, color, href,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  badge?: { text: string; tone: BadgeTone } | null;
  sub?: ReactNode;
  spark?: number[];
  color?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2 text-[13px] text-muted">
        <span>
          <span aria-hidden>{icon}</span> {label}
        </span>
        {badge && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${BADGE[badge.tone]}`}>{badge.text}</span>}
      </div>
      <div className="mt-1 font-display text-[24px] font-extrabold tracking-tight sm:text-[26px]">{value}</div>
      {sub && <div className="text-[12px] text-muted">{sub}</div>}
      {spark && <Sparkline points={spark} color={color} />}
    </>
  );
  const cls = "block rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5";
  return href ? (
    <Link href={href} className={`${cls} transition hover:-translate-y-0.5 hover:ring-line-2`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function DashCard({ title, right, children, className = "" }: { title: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5 ${className}`}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-[15px] font-bold">{title}</h3>
        {right && <div className="text-[12.5px] text-muted">{right}</div>}
      </div>
      {children}
    </section>
  );
}

export function ProgressRow({ label, pct, right, color = DASH_COLORS.blue }: { label: ReactNode; pct: number; right?: ReactNode; color?: string }) {
  const w = Math.max(0, Math.min(100, pct));
  return (
    <div>
      <div className="flex justify-between gap-2 text-[13px]">
        <span className="min-w-0 truncate">{label}</span>
        {right && <span className="shrink-0 text-muted">{right}</span>}
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg">
        <div className="h-full rounded-full" style={{ width: `${w}%`, background: color }} />
      </div>
    </div>
  );
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <span className="inline-flex flex-wrap gap-3">
      {items.map((i) => (
        <span key={i.name} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} aria-hidden />
          {i.name}
        </span>
      ))}
    </span>
  );
}

function smooth(p: [number, number][]) {
  if (!p.length) return "";
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1];
    const [x1, y1] = p[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx.toFixed(1)} ${y0.toFixed(1)} ${cx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

/** Gráfico de área com linhas suaves (uma ou mais séries) e rótulos do eixo X no começo, meio e fim. */
export function AreaChart({
  series, labels, format,
}: {
  series: { name: string; color: string; points: number[] }[];
  labels: string[];
  format: (v: number) => string;
}) {
  const W = 600;
  const H = 170;
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.points));
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => H - 6 - (v / max) * (H - 18);
  const mid = Math.floor((n - 1) / 2);
  return (
    <div>
      <div className="text-[11.5px] text-muted">{format(max)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-44 w-full" aria-hidden>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={W} y1={H - 6 - f * (H - 18)} y2={H - 6 - f * (H - 18)} stroke="var(--color-line-2)" vectorEffect="non-scaling-stroke" />
        ))}
        <line x1={0} x2={W} y1={H - 6} y2={H - 6} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
        {series.map((s) => {
          const line = smooth(s.points.map((v, i) => [x(i), y(v)]));
          return (
            <g key={s.name}>
              <path d={`${line} L${x(n - 1)} ${H - 6} L${x(0)} ${H - 6} Z`} fill={s.color} opacity={0.14} />
              <path d={line} fill="none" stroke={s.color} strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[11.5px] text-muted">
        <span>{labels[0]}</span>
        {n > 2 && <span>{labels[mid]}</span>}
        {n > 1 && <span>{labels[n - 1]}</span>}
      </div>
    </div>
  );
}
