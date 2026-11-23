import type { Metadata } from "next";
import Link from "next/link";
import { getSiteContact } from "@/lib/site-store";
import { SOLAR_CUSTOMER_TYPES } from "@/lib/solar";

export const metadata: Metadata = {
  title: "Energia solar",
  description: "Projeto, instalação e acompanhamento de energia solar para casa, comércio, propriedade rural e indústria. Peça um orçamento.",
};

const PASSOS = [
  { n: "1", t: "Você envia a conta de luz", d: "Pelo site, em poucos minutos. Se não tiver a conta à mão, informe o valor médio." },
  { n: "2", t: "A gente monta o projeto", d: "Calculamos o sistema para o seu consumo e o seu telhado e mandamos o orçamento." },
  { n: "3", t: "Instalação pela nossa equipe", d: "Equipe da loja faz a instalação, sem terceirizar." },
  { n: "4", t: "Ligação na distribuidora", d: "Cuidamos da documentação para o sistema ser ligado na rede e acompanhamos depois." },
];

const VANTAGENS = [
  { i: "💡", t: "Menos gasto com a conta de luz", d: "Você passa a gerar parte (ou toda) a energia que consome." },
  { i: "🌱", t: "Energia limpa", d: "Gerada pelo sol, sem barulho e sem fumaça." },
  { i: "🏡", t: "Valoriza o imóvel", d: "O sistema fica no imóvel e trabalha por muitos anos." },
  { i: "🤝", t: "Atendimento perto de você", d: "Loja física, equipe própria e suporte depois da instalação." },
];

const FAQ = [
  {
    q: "Preciso mandar a conta de luz?",
    a: "Ajuda bastante: é por ela que a gente vê o seu consumo real. Se não tiver agora, é só digitar o valor médio da conta.",
  },
  {
    q: "A minha conta de luz fica guardada onde?",
    a: "Num arquivo privado, que só a equipe da loja consegue abrir pelo painel. Ela é usada só para o seu orçamento.",
  },
  {
    q: "Quanto tempo leva para receber o orçamento?",
    a: "A equipe analisa e responde pelo WhatsApp. Se quiser agilizar, depois de enviar o pedido é só tocar em \"Chame no WhatsApp\".",
  },
];

export default async function EnergiaSolarPage() {
  const contact = await getSiteContact();
  return (
    <div className="pb-12">
      <section className="bg-[#14161A] px-5 py-16 text-white sm:py-24">
        <div className="mx-auto max-w-[1100px]">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-semibold">☀️ Intell Solar</span>
          <h1 className="font-display mt-4 max-w-3xl text-[clamp(34px,6vw,60px)] font-semibold leading-[1.05]">
            Energia solar para {contact.city} e região.
          </h1>
          <p className="mt-4 max-w-xl text-[17px] text-white/75">
            Gere a sua própria energia e pague menos na conta de luz. Projeto, instalação e acompanhamento feitos pela nossa equipe.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/energia-solar/orcamento" className="rounded-full bg-brand px-7 py-3.5 text-[16px] font-semibold text-[#14161A] transition hover:bg-[#FFB547]">
              Pedir orçamento
            </Link>
            <a href="#como-funciona" className="rounded-full px-7 py-3.5 text-[16px] font-medium ring-1 ring-white/25 transition hover:bg-white/10">
              Como funciona
            </a>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1100px] px-5">
        <section id="como-funciona" className="mt-14 scroll-mt-24">
          <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Como funciona</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PASSOS.map((p) => (
              <li key={p.n} className="rounded-[24px] bg-white p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-[16px] font-bold text-brand-700">{p.n}</span>
                <b className="mt-4 block text-[16px]">{p.t}</b>
                <p className="mt-1.5 text-[14px] text-muted">{p.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-14">
          <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Para quem é</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SOLAR_CUSTOMER_TYPES.map((t) => (
              <Link
                key={t.id}
                href="/energia-solar/orcamento"
                className="flex flex-col items-center gap-2 rounded-[24px] bg-white p-6 text-center transition hover:-translate-y-0.5"
              >
                <span className="text-[34px]">{t.icon}</span>
                <b className="text-[15px]">{t.label}</b>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-14">
          <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Por que vale a pena</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {VANTAGENS.map((v) => (
              <div key={v.t} className="flex gap-4 rounded-[24px] bg-white p-6">
                <span className="text-[28px]">{v.i}</span>
                <span>
                  <b className="block text-[16px]">{v.t}</b>
                  <span className="mt-1 block text-[14px] text-muted">{v.d}</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-14">
          <h2 className="font-display text-[clamp(26px,4vw,36px)] font-semibold">Perguntas frequentes</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="rounded-[20px] bg-white p-5">
                <summary className="cursor-pointer text-[15.5px] font-semibold">{f.q}</summary>
                <p className="mt-2 text-[14.5px] text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-14 rounded-[28px] bg-brand-50 p-8 text-center sm:p-12">
          <h2 className="font-display text-[clamp(24px,3.5vw,32px)] font-semibold">Quer saber quanto fica para você?</h2>
          <p className="mx-auto mt-2 max-w-lg text-[15px] text-muted">Mande a conta de luz e a {contact.name} prepara o seu orçamento.</p>
          <Link href="/energia-solar/orcamento" className="mt-6 inline-block rounded-full bg-ink px-7 py-3.5 text-[16px] font-semibold text-white transition hover:bg-black">
            Pedir orçamento
          </Link>
        </section>
      </div>
    </div>
  );
}
