import Link from "next/link";
import { brl } from "@/lib/format";
import { goalProgress } from "@/lib/goals";

/** Cartão de meta do mês (0065): vendido / meta, barra, quanto falta por dia e previsão pelo ritmo atual. */
export function GoalCard({ title, sold, goal, canEdit = false }: { title: string; sold: number; goal: number | null; canEdit?: boolean }) {
  const g = goalProgress(sold, goal);
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-muted">{title}</span>
        {g.pct != null && <b className={`text-[13px] ${g.onTrack ? "text-green" : "text-amber"}`}>{Math.round(g.pct * 100)}%</b>}
      </div>
      <div className="font-display mt-1.5 text-[24px] font-extrabold tracking-tight">
        {brl(sold)}
        {goal ? <span className="text-[14px] font-semibold text-muted"> / {brl(goal)}</span> : null}
      </div>
      {goal ? (
        <>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-line-2">
            <i className={`block h-full rounded-full ${g.onTrack ? "bg-green" : "bg-amber"}`} style={{ width: `${Math.min(100, (g.pct ?? 0) * 100)}%` }} />
          </div>
          <p className="mt-2 text-[12.5px] text-muted">
            {g.remaining ? (
              <>
                Faltam <b className="text-ink">{brl(g.remaining)}</b> · {brl(g.perDay ?? 0)}/dia nos {g.daysLeft} dia(s) restantes
              </>
            ) : (
              <b className="text-green">Meta batida! 🎉</b>
            )}
          </p>
          <p className="text-[12.5px] text-muted">
            No ritmo atual, o mês fecha em <b className={g.onTrack ? "text-green" : "text-amber"}>{brl(g.projected)}</b>
          </p>
        </>
      ) : (
        <p className="mt-2 text-[12.5px] text-muted">
          No ritmo atual, o mês fecha em <b className="text-ink">{brl(g.projected)}</b>.{" "}
          {canEdit && (
            <Link href="/admin/metas" className="font-semibold text-blue-700 hover:underline">
              Definir meta
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
