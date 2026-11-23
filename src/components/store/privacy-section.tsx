import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { openOrders } from "@/lib/account-deletion";
import { SubmitButton } from "@/components/admin/submit-button";
import { deleteAccount, setMarketing } from "@/app/(loja)/conta/privacy-actions";

/* Minha conta → Privacidade (LGPD · ROADMAP F1): ofertas, baixar meus dados e excluir a conta. */
export async function PrivacySection({ marketing }: { marketing: boolean }) {
  const user = await getUser();
  if (!user) return null;
  const abertos = await openOrders((await createClient()) as never, user.id);

  return (
    <section id="privacidade" className="scroll-mt-40 rounded-2xl border border-line bg-white p-6">
      <h2 className="font-display text-xl font-bold">Privacidade</h2>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-line-2 pb-4">
        <div className="text-sm">
          <b className="block">Ofertas e novidades</b>
          <span className="text-muted">
            {marketing ? "Ligado: você recebe ofertas por WhatsApp e e-mail." : "Desligado: você só recebe mensagens dos seus pedidos."}
          </span>
        </div>
        <form action={setMarketing}>
          <input type="hidden" name="on" value={marketing ? "0" : "1"} />
          <SubmitButton className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:shadow-md">
            {marketing ? "Não quero mais receber" : "Quero receber"}
          </SubmitButton>
        </form>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-2 py-4">
        <div className="text-sm">
          <b className="block">Baixar meus dados</b>
          <span className="text-muted">Arquivo com seu cadastro, pedidos, chamados e aceites dos termos.</span>
        </div>
        <a href="/conta/meus-dados" className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:shadow-md">
          Baixar (.json)
        </a>
      </div>

      <details className="pt-4 text-sm">
        <summary className="cursor-pointer font-semibold text-red">Excluir minha conta</summary>
        {abertos.length ? (
          <p className="mt-3 rounded-xl bg-amber/10 px-4 py-3 text-ink-2">
            {abertos.length > 1 ? "Você tem pedidos em andamento" : "Você tem um pedido em andamento"} (
            {abertos.map((o) => `#${o.number}`).join(", ")}). A conta pode ser excluída quando{" "}
            {abertos.length > 1 ? "todos forem entregues, retirados ou cancelados" : "ele for entregue, retirado ou cancelado"}.
          </p>
        ) : (
          <form action={deleteAccount} className="mt-3 space-y-3">
            <div className="rounded-xl bg-bg px-4 py-3 text-ink-2">
              <p><b>Apagamos:</b> seu acesso (e-mail e login com Google), nome, CPF, nascimento, WhatsApp, endereço, carrinho, avise-me e notificações.</p>
              <p className="mt-2">
                <b>Fica guardado</b>, como manda a lei: seus pedidos e pagamentos (com os dados da compra) pelo prazo fiscal, o
                histórico de aceites dos termos e os chamados de suporte sem seus dados de contato (histórico de garantia).
              </p>
              <p className="mt-2">Não dá para desfazer.</p>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Para confirmar, digite EXCLUIR</span>
              <input name="confirm" autoComplete="off" placeholder="EXCLUIR" className="w-full rounded-xl border border-line px-4 py-2.5 outline-none focus:border-red" />
            </label>
            <SubmitButton className="rounded-full bg-red px-5 py-2.5 font-semibold text-white">Excluir minha conta</SubmitButton>
          </form>
        )}
      </details>
    </section>
  );
}
