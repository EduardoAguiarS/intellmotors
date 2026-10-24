import Link from "next/link";
import { Field, Section, Toggle, inputCls } from "@/components/admin/ui";
import { OwnerSeal } from "@/components/store/owner-seal";
import { getOwner } from "@/lib/settings";

/** Seção do cadastro: selo "Escolha do Binho" + frase dele na primeira pessoa. */
export async function BinhoFields({ pick = false, note = "" }: { pick?: boolean; note?: string | null }) {
  const owner = await getOwner();
  return (
    <Section
      title={`Escolha do ${owner.name}`}
      desc="Selo de recomendação no card e, na página do produto, um bloco com o selo e a frase dele, antes do preço."
    >
      <div className="mt-4 flex items-center gap-3">
        <OwnerSeal photo={owner.photo} name={owner.name} size={48} />
        <Toggle name="binho_pick" defaultChecked={pick} label={`O ${owner.name} recomenda este produto`} />
      </div>
      {!owner.photo && (
        <p className="mt-2 text-xs text-muted">
          O selo está sem foto. Envie em{" "}
          <Link href="/admin/config#selo" className="font-semibold text-brand-700 underline">
            Configurações → Selo
          </Link>
          .
        </p>
      )}
      <Field
        label="Por que ele recomenda"
        hint="Opcional, até 280 caracteres. Na primeira pessoa e do jeito que ele fala. Ex.: “Uso esse no dia a dia: aguenta subida e a bateria dura a semana.”"
      >
        <textarea name="binho_note" rows={3} maxLength={280} defaultValue={note ?? ""} className={inputCls} />
      </Field>
    </Section>
  );
}
