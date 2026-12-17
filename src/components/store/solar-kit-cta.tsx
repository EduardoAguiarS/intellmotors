"use client";
import Link from "next/link";
import { brl } from "@/lib/format";
import { waLink } from "@/lib/store";
import { useSiteContact } from "./site-contact";
import { useAreaCookie } from "./area-switch";

/**
 * Kit solar (ou produto "só orçamento"): no lugar da sacola, "a partir de" + "Pedir orçamento deste kit"
 * (abre o formulário com o kit escolhido). A venda fecha no WhatsApp com o vendedor.
 */
export function SolarKitCta({
  slug, name, price, oldPrice, solar,
}: { slug: string; name: string; price: number; oldPrice: number | null; solar: boolean }) {
  useAreaCookie(solar ? "solar" : "mobilidade");
  const contact = useSiteContact();
  return (
    <div className="mt-4 rounded-[24px] bg-[#14161A] p-5 text-white sm:p-6">
      {/* preço 0 = "a definir" (0078): kit só orçamento pode ficar no site sem valor de referência */}
      {price > 0 ? (
        <>
          {oldPrice && <span className="block text-[13px] text-white/45 line-through">{brl(oldPrice)}</span>}
          <span className="block text-[13px] text-white/60">a partir de</span>
          <span className="font-display block text-[36px] font-semibold leading-none">{brl(price)}</span>
        </>
      ) : (
        <span className="font-display block text-[30px] font-semibold leading-none">Sob consulta</span>
      )}
      <p className="mt-2.5 text-[13.5px] leading-relaxed text-white/70">
        {price > 0 ? "Valor de referência. " : ""}O orçamento final depende do seu consumo, do telhado e da instalação.
      </p>
      <Link
        href={`/energia-solar/orcamento?kit=${encodeURIComponent(slug)}`}
        className="mt-5 block rounded-full bg-brand py-3.5 text-center text-[16px] font-semibold text-on-brand transition hover:brightness-110"
      >
        Pedir orçamento deste kit
      </Link>
      <a
        href={waLink(`Olá! Vi o ${name} no site e queria tirar uma dúvida.`, contact?.whatsapp)}
        target="_blank"
        rel="noopener"
        className="mt-2.5 block rounded-full py-3 text-center text-[14.5px] font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/10"
      >
        Tirar dúvidas no WhatsApp
      </a>
      <ul className="mt-4 space-y-1.5 text-[13px] text-white/70">
        <li>✓ Instalação completa pela equipe da loja</li>
        <li>✓ Venda e combinação de pagamento pelo WhatsApp</li>
      </ul>
    </div>
  );
}
