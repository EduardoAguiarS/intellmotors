import {
  actorNames, describeChange, fmtDateTime, getChanges, getStamp, whoLabel, type ChangeEntry,
} from "@/lib/authorship";
import { PersonLink } from "./person-link";

/*
 * Autoria no painel (docs/AUDITORIA.md). Componentes de servidor: buscam os dados sozinhos e somem em silêncio
 * se não houver o que mostrar (ex.: migration 0040 ainda não aplicada). Só use em telas que já conferiram a permissão.
 */

/** "🕓 Criado em 22/10/2026 15:19 por Eduardo · Alterado em 28/10/2026 07:12 por Maria" */
export async function Authorship({
  table, id, keyCol = "id", className = "",
}: { table: string; id?: string | number; keyCol?: string; className?: string }) {
  const s = await getStamp(table, id, keyCol);
  if (!s) return null;
  const names = await actorNames([s.created_by, s.updated_by]);
  const createdBy = whoLabel(s.created_by, s.created_via, names);
  const updatedBy = whoLabel(s.updated_by, s.updated_via, names);
  const changed = s.updated_at && s.updated_at !== s.created_at;

  return (
    <p className={`text-xs leading-relaxed text-muted ${className}`}>
      <span aria-hidden>🕓 </span>
      {s.created_at ? (
        <>
          Criado em {fmtDateTime(s.created_at)}
          {createdBy && <> por <b className="font-semibold text-ink-2"><PersonLink id={s.created_by} name={createdBy} /></b></>}
        </>
      ) : (
        "Criado antes do registro de autoria"
      )}
      {changed && s.updated_at && (
        <>
          {" · "}Alterado em {fmtDateTime(s.updated_at)}
          {updatedBy && <> por <b className="font-semibold text-ink-2"><PersonLink id={s.updated_by} name={updatedBy} /></b></>}
        </>
      )}
    </p>
  );
}

/**
 * Histórico completo (antes → depois de cada campo) de um ou mais registros.
 * `labels`: nome curto de cada registro quando há vários (ex.: id da variação → "Variação Preto").
 */
export async function ChangeHistory({
  sources, labels = {}, limit = 30, title = "Histórico de alterações", emptyText = "Nenhuma alteração registrada ainda.",
}: {
  sources: { table: string; keys: string[] | null }[];
  labels?: Record<string, string>;
  limit?: number;
  title?: string;
  emptyText?: string;
}) {
  const entries = await getChanges(sources, limit);
  const names = await actorNames(entries.map((e) => e.actor));

  // ligações (chave "a:b", ex.: permissão de um cargo, loja de uma pessoa) são "adicionadas"; cadastros são "criados"
  const opText = (e: ChangeEntry) =>
    e.op === "insert" ? (e.row_key.includes(":") ? "Adicionou" : "Criou") : e.op === "delete" ? "Removeu" : null;

  return (
    <details className="group">
      <summary className="cursor-pointer text-[13px] font-semibold text-brand-700">
        {title} {entries.length > 0 && <span className="font-normal text-muted">({entries.length}{entries.length === limit ? "+" : ""})</span>}
      </summary>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{emptyText}</p>
      ) : (
        <ol className="mt-3 space-y-2.5 border-l-2 border-line-2 pl-4 text-sm">
          {entries.map((e) => {
            const who = whoLabel(e.actor, e.via, names) ?? "Sistema";
            const label = labels[e.row_key];
            const lines = describeChange(e);
            return (
              <li key={e.id}>
                <span className="text-xs text-muted">
                  {fmtDateTime(e.at)} · <b className="font-semibold text-ink-2"><PersonLink id={e.actor} name={who} /></b>
                  {label && <> · {label}</>}
                </span>
                {opText(e) ? (
                  <span className="block">{opText(e)} {label ? "" : "o registro"}</span>
                ) : (
                  lines.map((l, i) => <span key={i} className="block">{l}</span>)
                )}
              </li>
            );
          })}
        </ol>
      )}
    </details>
  );
}
