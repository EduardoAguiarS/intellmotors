import { DURATIONS, KINDS, durationOf, toLocalInput, type AppointmentKind } from "@/lib/agenda";
import { Field, btn, inputCls } from "@/components/admin/ui";
import { shortStoreName } from "@/lib/admin-store";
import { formatWhatsapp } from "@/lib/stores";

export type FormDefaults = {
  kind?: AppointmentKind;
  store_id?: string;
  quote_id?: string | null;
  title?: string;
  customer_name?: string | null;
  customer_whatsapp?: string | null;
  address?: string | null;
  city?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  notes?: string | null;
  staff?: string[];
  responsible_id?: string | null;
};

/** Formulário de compromisso (novo e editar). */
export function AppointmentForm({
  action, defaults, stores, people, submit,
}: {
  action: (fd: FormData) => Promise<void>;
  defaults: FormDefaults;
  stores: { id: string; name: string }[];
  people: { user_id: string; name: string }[];
  submit: string;
}) {
  const start = defaults.starts_at ? new Date(defaults.starts_at) : null;
  const hours = start && defaults.ends_at ? durationOf(start, new Date(defaults.ends_at)) : 2;
  return (
    <form action={action}>
      {defaults.quote_id && <input type="hidden" name="quote_id" value={defaults.quote_id} />}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Tipo" required>
          <select name="kind" defaultValue={defaults.kind ?? "instalacao"} className={inputCls}>
            {(Object.keys(KINDS) as AppointmentKind[]).filter((k) => k !== "homologacao" || defaults.kind === k).map((k) => (
              <option key={k} value={k}>{KINDS[k].icon} {KINDS[k].label}</option>
            ))}
          </select>
        </Field>
        {stores.length > 1 ? (
          <Field label="Loja" required>
            <select name="store_id" defaultValue={defaults.store_id ?? stores[0]?.id} className={inputCls}>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{shortStoreName(s.name)}</option>
              ))}
            </select>
          </Field>
        ) : (
          <input type="hidden" name="store_id" value={defaults.store_id ?? stores[0]?.id ?? ""} />
        )}
        <Field label="Data e hora" required>
          <input type="datetime-local" name="starts_at" required defaultValue={start ? toLocalInput(start) : ""} className={inputCls} />
        </Field>
        <Field label="Duração">
          <select name="hours" defaultValue={String(hours)} className={inputCls}>
            {DURATIONS.map((h) => (
              <option key={h} value={h}>{h === 1 ? "1 hora" : `${h} horas`}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Título" hint="Vazio = tipo + nome do cliente (ex.: Instalação · Maria).">
        <input name="title" maxLength={160} defaultValue={defaults.title ?? ""} className={inputCls} />
      </Field>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Cliente"><input name="customer_name" maxLength={120} defaultValue={defaults.customer_name ?? ""} className={inputCls} /></Field>
        <Field label="WhatsApp do cliente">
          <input name="customer_whatsapp" inputMode="tel" defaultValue={defaults.customer_whatsapp ? formatWhatsapp(defaults.customer_whatsapp) : ""} placeholder="(18) 99999-9999" className={inputCls} />
        </Field>
        <Field label="Endereço"><input name="address" maxLength={300} defaultValue={defaults.address ?? ""} className={inputCls} /></Field>
        <Field label="Cidade"><input name="city" maxLength={80} defaultValue={defaults.city ?? ""} className={inputCls} /></Field>
      </div>
      <div className="mt-4">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Equipe escalada</span>
        {people.length ? (
          <div className="flex flex-wrap gap-2 text-[14px]">
            {people.map((p) => (
              <label key={p.user_id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 has-[:checked]:border-brand has-[:checked]:bg-brand-50">
                <input type="checkbox" name="staff" value={p.user_id} defaultChecked={defaults.staff?.includes(p.user_id)} className="h-4 w-4" /> {p.name}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-muted">Ninguém da equipe cadastrado ainda (Painel → Equipe e cargos).</p>
        )}
        <p className="mt-1 text-[12px] text-muted">Quem for escalado recebe aviso no celular e o lembrete na véspera.</p>
      </div>
      <Field label="Responsável" hint="Recebe a cobrança se o compromisso passar do horário sem atualizar o status.">
        <select name="responsible_id" defaultValue={defaults.responsible_id ?? ""} className={inputCls}>
          <option value="">Sem responsável (avisa a equipe escalada)</option>
          {people.map((p) => (
            <option key={p.user_id} value={p.user_id}>{p.name}</option>
          ))}
        </select>
      </Field>
      <Field label="Observações" hint="Material, acesso ao telhado, ponto de referência…">
        <textarea name="notes" rows={3} maxLength={4000} defaultValue={defaults.notes ?? ""} className={inputCls} />
      </Field>
      <button className={`${btn("dark")} mt-5`}>{submit}</button>
    </form>
  );
}
