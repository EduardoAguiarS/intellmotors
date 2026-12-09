"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { runTour, whenNoDialog, type TourStep } from "@/components/tour/run-tour";

const KEY = "intell-tour-site";

function steps(): TourStep[] {
  const area = () => [...document.querySelectorAll("header button")].find((b) => b.textContent?.includes("Energia solar") && b.getClientRects().length > 0)?.parentElement;
  const loja = () =>
    [...document.querySelectorAll("div, p")].find((e) => (e.textContent ?? "").includes("Sua loja") && (e.textContent ?? "").length < 140 && e.children.length < 6 && e.getClientRects().length > 0);
  return [
    { title: "👋 Boas-vindas à Intellsolar Motors", text: "Um tour de 1 minuto para você achar tudo no site. Dá para sair a qualquer momento." },
    { el: area, title: "☀️ 🛵 Duas lojas em uma", text: "Troque aqui entre <b>Mobilidade elétrica</b> (bikes, scooters, triciclos e motos) e <b>Energia solar</b>." },
    { el: loja, title: "📍 Sua loja", text: "A loja que atende você: preço, estoque e entrega são dela. Toque em <b>Trocar</b> para escolher outra." },
    { el: 'nav[aria-label="Categorias"], button[aria-label="Abrir menu"]', title: "🗂️ Categorias", text: "Todos os produtos por tipo, e as ofertas." },
    { el: 'input[aria-label="Buscar produtos"], button[aria-label="Buscar"], a[aria-label="Buscar"]', title: "🔎 Busca", text: "Procure pelo nome ou modelo." },
    { el: 'a[aria-label="Entrar"], a[aria-label="Minha conta e pedidos"]', title: "👤 Sua conta", text: "Entre para comprar, acompanhar seus pedidos e pedir orçamento solar." },
    { el: 'a[href="/carrinho"]', title: "🛍️ Sacola", text: "Os produtos que você escolheu. Pague com Pix (com desconto), cartão parcelado ou combine com o vendedor." },
    { el: 'button[aria-label^="Atendimento"]', title: "💬 Atendimento", text: "Dúvida, assistência ou pedido: fale com a loja pelo WhatsApp ou abra um chamado." },
    { title: "✅ Pronto!", text: "O passo a passo de compra fica em <a href=\"/como-comprar\">Como comprar</a>. Para ver este tour de novo: rodapé → <b>Fazer o tour</b>." },
  ];
}

function Inner() {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const want = search.get("tour") === "1";
    let seen = true;
    try {
      seen = !!localStorage.getItem(KEY);
    } catch {}
    if (!want && (pathname !== "/" || seen)) return;
    const t = window.setTimeout(
      () =>
        whenNoDialog(() =>
          runTour(steps(), () => {
            try {
              localStorage.setItem(KEY, "1");
            } catch {}
            if (want) router.replace(pathname);
          })
        ),
      1200
    );
    return () => window.clearTimeout(t);
  }, [pathname, search, router]);
  return null;
}

/** Tour do cliente no site (09/12/2026): sozinho na 1ª visita à home; de novo pelo rodapé (“Fazer o tour”). */
export function StoreTour() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
