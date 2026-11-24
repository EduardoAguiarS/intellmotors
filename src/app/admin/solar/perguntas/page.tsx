import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { QUESTION_KINDS, SOLAR_CUSTOMER_TYPES, type SolarQuestion } from "@/lib/solar";
import { Card, Chip, Field, Flash, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { saveSolarQuestion } from "../actions";

export const metadata = { title: "Perguntas do orçamento solar" };

function QuestionForm({ q, writable }: { q: SolarQuestion | null; writable: boolean }) {
  return (
    <form action={saveSolarQuestion.bind(null, q?.id ?? null)} className="grid gap-x-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Pergunta" required><input name="label" required maxLength={200} defaultValue={q?.label ?? ""} className={inputCls} /></Field>
      </div>
      <Field label="Tipo de resposta" required>
        <select name="kind" defaultValue={q?.kind ?? "choice"} className={inputCls}>
          {QUESTION_KINDS.map((k) => (
            <option key={k.id} value={k.id}>{k.label}</option>
          ))}
        </select>
      </Field>
      <Field label="Ordem" hint="Menor aparece antes (ex.: 10, 20, 30).">
        <input name="sort_order" inputMode="numeric" defaultValue={q?.sort_order ?? 100} className={inputCls} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Opções" hint="Só para “Escolha uma opção” e “Várias escolhas”: uma por linha (pelo menos 2).">
          <textarea name="options" rows={4} defaultValue={(q?.options ?? []).join("\n")} className={inputCls} />
        </Field>
        <Field label="Explicação para o cliente" hint="Opcional. Aparece em letra pequena embaixo da pergunta.">
          <input name="help" maxLength={300} defaultValue={q?.help ?? ""} className={inputCls} />
        </Field>
      </div>
      <div className="sm:col-span-2 mt-3">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Para quem aparece</span>
        <div className="flex flex-wrap gap-3 text-[14px]">
          {SOLAR_CUSTOMER_TYPES.map((t) => (
            <label key={t.id} className="flex items-center gap-1.5">
              <input type="checkbox" name="audience" value={t.id} defaultChecked={q?.audience.includes(t.id) ?? false} /> {t.icon} {t.label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-[12px] text-muted">Nenhum marcado = aparece para todos.</p>
      </div>
      <div className="sm:col-span-2 mt-3 flex flex-wrap gap-5 text-[14px]">
        <label className="flex items-center gap-1.5"><input type="checkbox" name="required" defaultChecked={q?.required ?? false} /> Obrigatória</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" name="active" defaultChecked={q?.active ?? true} /> Aparece no formulário</label>
      </div>
      {writable && (
        <div className="sm:col-span-2">
          <button className={`${btn("dark", "sm")} mt-4`}>{q ? "Salvar pergunta" : "Criar pergunta"}</button>
        </div>
      )}
    </form>
  );
}

export default async function PerguntasSolarPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const me = await requirePermission("solar", "read");
  const writable = can(me, "solar", "write");
  const { ok, erro } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("solar_questions")
    .select("id, label, help, kind, options, required, audience, sort_order, active")
    .order("sort_order")
    .order("label");
  const questions = (data ?? []) as SolarQuestion[];
  const kindLabel = (k: string) => QUESTION_KINDS.find((x) => x.id === k)?.label ?? k;
  const who = (a: string[]) => (a.length ? a.map((id) => SOLAR_CUSTOMER_TYPES.find((t) => t.id === id)?.label ?? id).join(", ") : "Todos");

  return (
    <>
      <PageHeader
        title="Perguntas do orçamento solar"
        desc="O que o formulário pergunta, conforme o tipo de imóvel. As respostas aparecem em cada pedido."
        actions={
          <>
            <Link href="/energia-solar/orcamento" target="_blank" className={btn("default", "sm")}>Ver formulário ↗</Link>
            <Link href="/admin/solar" className={btn("ghost", "sm")}>← Orçamentos</Link>
          </>
        }
      />
      <Flash ok={ok} erro={erro} />

      {writable && (
        <Card className="mb-5 p-5">
          <details>
            <summary className="cursor-pointer text-[15px] font-semibold">+ Nova pergunta</summary>
            <div className="mt-3"><QuestionForm q={null} writable={writable} /></div>
          </details>
        </Card>
      )}

      <div className="space-y-3">
        {questions.map((q) => (
          <Card key={q.id} className="p-5">
            <details>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                <span className="text-[12px] text-muted">{q.sort_order}</span>
                <b className="text-[15px]">{q.label}</b>
                <Chip tone="neutral">{kindLabel(q.kind)}</Chip>
                <Chip tone={q.audience.length ? "brand" : "info"}>{who(q.audience)}</Chip>
                {q.required && <Chip tone="warn">Obrigatória</Chip>}
                {!q.active && <Chip tone="bad">Desligada</Chip>}
              </summary>
              <div className="mt-3"><QuestionForm q={q} writable={writable} /></div>
            </details>
          </Card>
        ))}
      </div>
    </>
  );
}
