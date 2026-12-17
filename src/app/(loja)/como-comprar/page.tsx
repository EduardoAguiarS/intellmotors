import Link from "next/link";
import type { ReactNode } from "react";
import { getSettings } from "@/lib/settings";
import { paymentMethodsText } from "@/lib/payment";

export const metadata = {
  title: "Como comprar",
  description: "Como comprar bicicletas, scooters e triciclos elétricos e como pedir o orçamento de energia solar na Intellsolar Motors.",
};

function Steps({ items }: { items: { title: string; text: ReactNode }[] }) {
  return (
    <ol className="mt-5 grid gap-3 md:grid-cols-3">
      {items.map((s, i) => (
        <li key={s.title} className="rounded-2xl bg-white p-5 ring-1 ring-line">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">{i + 1}</span>
          <h3 className="mt-3 font-display text-[16px] font-bold">{s.title}</h3>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** Como comprar (09/12/2026): o passo a passo de Mobilidade e de Energia solar, para quem chega pela primeira vez. */
export default async function ComoComprarPage() {
  // formas de pagamento conforme Configurações → Pagamentos (0080)
  const settings = await getSettings();
  const payText = paymentMethodsText(settings);
  const online = settings.online_pix_enabled || settings.online_card_enabled;
  return (
    <main className="mx-auto max-w-[1080px] px-5 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">Como comprar</h1>
      <p className="mt-2 max-w-2xl text-ink-2">Mobilidade elétrica pelo site ou com o vendedor, e energia solar com orçamento feito para a sua conta de luz.</p>

      <section className="mt-10">
        <h2 className="font-display text-xl font-bold">🛵 Bicicletas, scooters, triciclos e motos elétricas</h2>
        <Steps
          items={[
            { title: "Escolha a loja e o produto", text: <>A loja mais perto de você aparece no topo do site (dá para trocar). Veja a ficha técnica, as cores e o preço.</> },
            { title: "Compre ou combine com o vendedor", text: online
              ? <>Pague no site ({payText.replace(" ou combinado com o vendedor", "")}) ou escolha combinar com o vendedor pelo WhatsApp.</>
              : <>Finalize o pedido no site e combine o pagamento com o vendedor pelo WhatsApp (maquininha, transferência ou financiamento).</> },
            { title: "Receba ou retire", text: <>A loja entrega na sua cidade, se ela for atendida, ou você retira na loja. Acompanhe tudo em <Link href="/conta" className="font-semibold underline">Meus pedidos</Link>.</> },
          ]}
        />
      </section>

      <section className="mt-12">
        <h2 className="font-display text-xl font-bold">☀️ Energia solar</h2>
        <Steps
          items={[
            { title: "Peça o orçamento", text: <>Preencha o formulário em <Link href="/energia-solar/orcamento" className="font-semibold underline">Energia solar</Link> e mande a foto da conta de luz.</> },
            { title: "Receba a proposta", text: <>A equipe dimensiona o sistema e envia a proposta com a produção e a economia estimadas, pelo WhatsApp ou e-mail.</> },
            { title: "Instalação", text: <>Fechado o pedido, a loja agenda a visita técnica e a instalação, e cuida da conexão com a distribuidora.</> },
          ]}
        />
      </section>

      <section className="mt-12 grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 ring-1 ring-line">
          <h3 className="font-semibold">💳 Pagamento</h3>
          <p className="mt-1 text-[14px] text-ink-2">{payText}{online ? " (inclusive financiamento)" : ""}.</p>
        </div>
        <div className="rounded-2xl bg-white p-5 ring-1 ring-line">
          <h3 className="font-semibold">🛡️ Garantia e trocas</h3>
          <p className="mt-1 text-[14px] text-ink-2">
            Veja a <Link href="/garantia" className="underline">garantia</Link> e as regras de <Link href="/trocas-e-devolucoes" className="underline">trocas e devoluções</Link>.
          </p>
        </div>
        <div className="rounded-2xl bg-white p-5 ring-1 ring-line">
          <h3 className="font-semibold">💬 Ajuda</h3>
          <p className="mt-1 text-[14px] text-ink-2">
            Dúvida, assistência ou pedido: <Link href="/suporte" className="underline">abra um chamado</Link> ou fale com a loja pelo WhatsApp.
          </p>
        </div>
      </section>
    </main>
  );
}
