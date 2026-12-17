import { fmtDateTime } from "@/lib/format";
import { ATTACH_KINDS, kindLabel, type Attachment } from "@/lib/attachments";
import { deleteAttachment, uploadAttachment } from "@/app/admin/anexos/actions";
import { BillFileInput } from "./bill-file-input";
import { ConfirmSubmit } from "./confirm-submit";
import { btn, inputCls } from "./ui";

const size = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1).replace(".", ",")} MB`);

/**
 * Anexos da venda (0072): lista com visualização (foto em miniatura, PDF aberto ali mesmo, Word para baixar) e envio.
 * Componente de servidor; quem chama já conferiu que a pessoa vê a venda.
 */
export function AttachmentsBlock({
  target, id, items, canEdit, defaultKind = "recibo",
}: { target: "order" | "quote"; id: string; items: Attachment[]; canEdit: boolean; defaultKind?: string }) {
  return (
    <div id="anexos" className="scroll-mt-24">
      {items.length === 0 ? (
        <p className="mt-2 text-[13px] text-muted">Nenhum anexo ainda.</p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {items.map((a) => (
            <li key={a.id} className="rounded-xl border border-line-2 p-3 text-[13px]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <b className="block">{kindLabel(a.kind)}</b>
                  <span className="block truncate text-xs text-muted">{a.name} · {size(a.size_bytes)} · {fmtDateTime(a.created_at)}</span>
                </div>
                {canEdit && (
                  <form action={deleteAttachment.bind(null, target, id, a.id)}>
                    <ConfirmSubmit message="Tirar este anexo? O arquivo é apagado." className="-my-2 inline-block py-2 text-[12.5px] font-medium text-red hover:underline">
                      Tirar
                    </ConfirmSubmit>
                  </form>
                )}
              </div>
              {a.url && a.mime.startsWith("image/") && (
                <a href={a.url} target="_blank" rel="noopener" className="mt-2 block overflow-hidden rounded-lg ring-1 ring-line">
                  {/* eslint-disable-next-line @next/next/no-img-element -- link temporário do arquivo privado */}
                  <img src={a.url} alt={kindLabel(a.kind)} className="max-h-56 w-full object-contain bg-bg" />
                </a>
              )}
              {a.url && a.mime === "application/pdf" && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[13px] font-medium text-brand-700">👁 Ver o PDF aqui</summary>
                  <iframe src={a.url} title={a.name} className="mt-2 h-96 w-full rounded-lg ring-1 ring-line" />
                  <a href={a.url} target="_blank" rel="noopener" className="mt-1 inline-block text-xs text-brand-700 hover:underline">
                    Abrir em outra aba
                  </a>
                </details>
              )}
              {a.url && !a.mime.startsWith("image/") && a.mime !== "application/pdf" && (
                <a href={a.url} className={`${btn("default", "sm")} mt-2`}>⬇️ Baixar o arquivo</a>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form action={uploadAttachment.bind(null, target, id)} className="mt-3 grid gap-2">
          <select name="kind" defaultValue={defaultKind} className={inputCls} aria-label="Tipo do anexo">
            {ATTACH_KINDS.map((k) => (
              <option key={k.id} value={k.id}>{k.label}</option>
            ))}
          </select>
          <BillFileInput name="file" docs label="Enviar foto, PDF ou Word" />
          <button className={btn("dark", "sm")}>Anexar</button>
        </form>
      )}
    </div>
  );
}
