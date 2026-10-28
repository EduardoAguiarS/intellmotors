"use client";

import { useState } from "react";

type Opt = { id: string; name: string; city: string; state: string; active: boolean };

/**
 * Campo "Lojas" da equipe: "Todas as lojas" ou as lojas escolhidas.
 * Vai dentro de um <form>; envia store_access (marca que o campo existe), all_stores e store_ids.
 * canAll = quem está editando pode dar "todas" (senão, só escolhe entre as lojas que ele vê).
 */
export function StoreAccessPicker({
  stores,
  defaultAll,
  defaultIds,
  canAll,
  disabled = false,
}: {
  stores: Opt[];
  defaultAll: boolean;
  defaultIds: string[];
  canAll: boolean;
  disabled?: boolean;
}) {
  const [all, setAll] = useState(canAll ? defaultAll : false);

  return (
    <div>
      <input type="hidden" name="store_access" value="1" />
      {canAll && (
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line-2 bg-white px-3.5 py-2.5 text-[13.5px] has-[:checked]:border-brand-500/40 has-[:checked]:bg-brand-50">
          <input
            type="checkbox"
            name="all_stores"
            checked={all}
            disabled={disabled}
            onChange={(e) => setAll(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-brand-600)]"
          />
          <span>
            <b className="block">Todas as lojas</b>
            <span className="text-xs text-muted">Inclusive as que forem abertas depois.</span>
          </span>
        </label>
      )}

      {!all && (
        <div className={`grid gap-1.5 ${canAll ? "mt-2" : ""}`}>
          {stores.map((s) => (
            <label
              key={s.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line-2 bg-white px-3.5 py-2 text-[13.5px] has-[:checked]:border-brand-500/40 has-[:checked]:bg-brand-50"
            >
              <input
                type="checkbox"
                name="store_ids"
                value={s.id}
                defaultChecked={defaultIds.includes(s.id)}
                disabled={disabled}
                className="h-4 w-4 accent-[var(--color-brand-600)]"
              />
              <span className="min-w-0">
                <b className="block truncate">{s.name}</b>
                <span className="text-xs text-muted">
                  {s.city}/{s.state}
                  {!s.active && " · inativa"}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
