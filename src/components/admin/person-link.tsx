"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { getPersonCard, type PersonCard } from "@/app/admin/pessoa/actions";
import { maskPhone } from "@/lib/validators";
import { btn } from "./ui";

/**
 * Nome clicável (07/12/2026): abre um cartão com o perfil da pessoa (equipe ou cliente).
 * Use em todo nome de pessoa no painel: <PersonLink id={userId} name="Maria" />. Sem id, mostra só o nome.
 */
export function PersonLink({ id, name, className = "" }: { id: string | null | undefined; name: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState<PersonCard | null | undefined>(undefined);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (open && ref.current && !ref.current.open) ref.current.showModal();
  }, [open]);

  if (!id) return <span className={className}>{name}</span>;

  const show = () => {
    setOpen(true);
    if (card === undefined) start(async () => setCard(await getPersonCard(id)));
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        title="Ver perfil"
        className={`cursor-pointer font-[inherit] underline decoration-dotted underline-offset-2 hover:text-brand-700 ${className}`}
      >
        {name}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={ref}
            onClose={() => setOpen(false)}
            onClick={(e) => e.target === ref.current && ref.current?.close()}
            className="m-auto w-[min(92vw,380px)] rounded-2xl p-0 text-left text-ink shadow-xl backdrop:bg-black/40"
          >
            <div className="p-5">
              {card === undefined || pending ? (
                <p className="py-6 text-center text-sm text-muted">Carregando…</p>
              ) : card === null ? (
                <p className="py-6 text-center text-sm text-muted">Não encontramos o perfil desta pessoa.</p>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-50 text-lg font-bold text-brand-700">
                      {card.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <b className="block truncate text-[15px]">{card.name}</b>
                      <span className="text-xs text-muted">
                        {card.kind === "equipe" ? card.role ?? "Equipe" : "Cliente"}
                        {card.kind === "equipe" && !card.active && " · inativo"}
                      </span>
                    </div>
                  </div>
                  <dl className="mt-4 space-y-2 text-sm">
                    {card.stores && <Row label="Lojas">{card.stores}</Row>}
                    {card.email && (
                      <Row label="E-mail">
                        <a href={`mailto:${card.email}`} className="text-brand-700 hover:underline">{card.email}</a>
                      </Row>
                    )}
                    {card.whatsapp && (
                      <Row label="WhatsApp">
                        <a
                          href={`https://wa.me/${card.whatsapp.startsWith("55") ? card.whatsapp : `55${card.whatsapp}`}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-brand-700 hover:underline"
                        >
                          {maskPhone(card.whatsapp)}
                        </a>
                      </Row>
                    )}
                    {card.since && <Row label="Na equipe desde">{card.since}</Row>}
                  </dl>
                </>
              )}
              <button type="button" onClick={() => ref.current?.close()} className={`${btn("default", "sm")} mt-5 w-full`}>
                Fechar
              </button>
            </div>
          </dialog>,
          document.body
        )}
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right">{children}</dd>
    </div>
  );
}
