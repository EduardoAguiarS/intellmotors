import type { Meter } from "@/lib/catalog";

/**
 * Medidor segmentado, como a barra de bateria do painel de um patinete/moto elétrica.
 * A escala é relativa ao catálogo: o produto com mais autonomia enche todas as barras.
 */
export function SpecMeter({ m, size = "md", tone = "light" }: { m: Meter; size?: "sm" | "md" | "lg"; tone?: "light" | "dark" }) {
  const segs = size === "sm" ? 10 : 14;
  const filled = Math.max(1, Math.round(m.ratio * segs));
  const dark = tone === "dark";
  const valueCls =
    size === "lg" ? "text-[30px]" : size === "md" ? "text-[20px]" : "text-[13px]";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className={`${size === "sm" ? "text-[12px]" : "text-[13px]"} ${dark ? "text-white/55" : "text-muted"}`}>{m.label}</span>
        <span className={`font-display font-semibold tabular-nums ${valueCls} ${dark ? "text-white" : "text-ink"}`}>
          {m.value}
          <span className="ml-1 text-[0.62em] font-medium opacity-60">{m.unit}</span>
        </span>
      </div>
      <div className={`flex gap-[3px] ${size === "sm" ? "mt-1" : "mt-2"}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(m.ratio * 100)} aria-label={`${m.label}: ${m.value} ${m.unit}`}>
        {Array.from({ length: segs }, (_, i) => (
          <span
            key={i}
            className={`${size === "sm" ? "h-[5px]" : "h-[7px]"} flex-1 rounded-[2px] ${
              i < filled ? (i === filled - 1 ? "bg-brand-tip" : "bg-brand") : dark ? "bg-white/[.09]" : "bg-[#E4E6EA]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
