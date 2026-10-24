import { Field, Section, Toggle, inputCls } from "@/components/admin/ui";
import { BinhoAvatar } from "@/components/store/binho";
import { OWNER } from "@/lib/store";

/** Seção do cadastro: selo "Escolha do Binho" + frase dele na primeira pessoa. */
export function BinhoFields({ pick = false, note = "" }: { pick?: boolean; note?: string | null }) {
  return (
    <Section
      title={`Escolha do ${OWNER.name}`}
      desc="Selo de recomendação no card e, na página do produto, um bloco com a foto e a frase dele, antes do preço."
    >
      <div className="mt-4 flex items-center gap-3">
        <BinhoAvatar size={40} ring />
        <Toggle name="binho_pick" defaultChecked={pick} label={`O ${OWNER.name} recomenda este produto`} />
      </div>
      <Field
        label="Por que ele recomenda"
        hint="Opcional, até 280 caracteres. Na primeira pessoa e do jeito que ele fala. Ex.: “Uso esse no dia a dia: aguenta subida e a bateria dura a semana.”"
      >
        <textarea name="binho_note" rows={3} maxLength={280} defaultValue={note ?? ""} className={inputCls} />
      </Field>
    </Section>
  );
}
