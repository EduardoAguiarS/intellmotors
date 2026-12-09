"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { runTour, type TourStep } from "@/components/tour/run-tour";
import { finishOnboarding } from "@/app/admin/onboarding/actions";

/** Telas que o tour da equipe apresenta (só as que aparecem no menu da pessoa, na área em que ela está). */
const NAV: [string, string, string][] = [
  ["/admin", "📊 Painel", "O resumo do dia: vendas, o que precisa de ação, metas e agenda."],
  ["/admin/notificacoes", "🔔 Avisos", "Tudo o que chega no celular fica aqui também: pedido pago, orçamento novo, compromisso atrasado."],
  ["/admin/solar", "☀️ Orçamentos", "Pedidos de energia solar: assuma, mande a proposta em PDF e acompanhe até a instalação."],
  ["/admin/agenda", "📅 Agenda", "Visitas, instalações e entregas. Atualize o status para não receber cobrança de atraso."],
  ["/admin/pedidos", "📦 Pedidos", "Vendas do site e do balcão. Use “Venda manual” para registrar uma venda feita na loja ou no WhatsApp."],
  ["/admin/liberacoes", "📍 Liberações", "Clientes fora da área de entrega pedindo para comprar: libere ou recuse."],
  ["/admin/produtos", "🛴 Produtos", "Cadastro com fotos, cores, preço e ficha técnica."],
  ["/admin/estoque", "📋 Estoque", "Entradas com nota fiscal, transferências entre lojas e o que comprar."],
  ["/admin/relatorios", "📈 Relatórios", "Gráficos do período, impressão das tabelas e planilha."],
  ["/admin/desempenho", "🏆 Desempenho", "Suas vendas, meta e comissão do mês."],
];

function staffSteps(superadmin: boolean): TourStep[] {
  const loja = () => [...document.querySelectorAll("aside span")].find((e) => e.textContent?.trim().toLowerCase() === "loja")?.nextElementSibling;
  const mais = () => [...document.querySelectorAll("nav button, nav a")].find((e) => e.textContent?.trim().endsWith("Mais"));
  return [
    { title: "👋 Boas-vindas ao painel", text: "Um tour rápido pelas partes que você vai usar no dia a dia. Dá para sair a qualquer momento." },
    { el: loja, title: "🏬 Loja", text: "Escolha a loja que você está vendo. Em “Todas as lojas”, os números somam as lojas que você acessa." },
    {
      el: '[role="tablist"][aria-label="Área do painel"]',
      title: "☀️ 🛵 ⚙️ Áreas",
      text: "Solar, Mobilidade e Geral: cada área mostra só as telas dela. A bolinha vermelha avisa que tem algo pendente na outra área.",
    },
    ...NAV.map(([href, title, text]) => ({ el: `nav a[href="${href}"]`, title, text })),
    { el: mais, title: "☰ Mais", text: "No celular, as outras telas e a sua conta ficam aqui." },
    ...(superadmin
      ? [{ el: "#configure-loja", title: "🚀 Configure a sua loja", text: "Siga esta lista: cada item abre a tela certa com um guia do que preencher. Ela se marca sozinha e some quando tudo estiver pronto." }]
      : []),
    { title: "✅ Pronto!", text: "Para ver este tour de novo: área <b>Geral → 🧭 Ver o tour</b> (no celular, em <b>Mais</b>)." },
  ];
}

/** Guia de cada tela do cadastro inicial (aberto pelo checklist “Configure a sua loja”, com ?guia=1). */
const back = "Depois de salvar, volte ao <b>Painel</b>: o item fica ✅ e você segue para o próximo.";
const GUIDE: Record<string, TourStep[]> = {
  "/admin/lojas": [
    { el: "main h1", title: "🏬 Lojas", text: "Cadastre cada loja: nome, endereço do CNPJ, WhatsApp, horário, razão social, CNPJ e inscrição estadual. Esses dados saem no site, no recibo e na proposta." },
    { el: "main form", title: "Preencha e salve", text: back },
  ],
  "/admin/areas": [
    { el: "main h1", title: "🗺️ Áreas atendidas", text: "Diga quais cidades (ou faixas de CEP) cada loja atende, o valor do frete e a partir de quanto ele fica grátis." },
    { el: "main form", title: "Preencha e salve", text: back },
  ],
  "/admin/categorias": [
    { el: "main h1", title: "🗂️ Categorias", text: "Crie as categorias do site (bikes, scooters, triciclos, kits solares) e as de peças e materiais, que ficam fora do site." },
    { el: "main form", title: "Preencha e salve", text: back },
  ],
  "/admin/produtos": [
    { el: "main h1", title: "🛴 Produtos e kits", text: "Cadastre cada produto com fotos, cores (variações), preço e ficha técnica. Nos kits solares, monte a composição com as peças." },
    { el: "main a[href*='novo'], main form", title: "Comece por aqui", text: back },
  ],
  "/admin/estoque": [
    { el: "main h1", title: "📋 Estoque inicial", text: "Conte o que tem em cada loja e registre como entrada, com o número e a foto da nota fiscal de compra." },
    { el: "#formulario, main form", title: "Registrar entrada", text: back },
  ],
  "/admin/equipe": [
    { el: "main h1", title: "👥 Equipe e cargos", text: "Convide cada pessoa pelo e-mail e escolha o cargo e as lojas que ela acessa. Comissão e metas ficam em Desempenho." },
    { el: "main form", title: "Convidar", text: back },
  ],
  "/admin/solar/perguntas": [
    { el: "main h1", title: "📝 Perguntas do formulário solar", text: "As perguntas que o cliente responde ao pedir o orçamento de energia solar." },
    { el: "main form", title: "Preencha e salve", text: back },
  ],
  "/admin/home": [
    { el: "main h1", title: "🖼️ Banners e destaques", text: "As imagens grandes da home e os produtos em destaque, de Mobilidade e de Energia solar." },
    { el: "main form", title: "Preencha e salve", text: back },
  ],
  "/admin/metas": [
    { el: "main h1", title: "🎯 Metas do mês", text: "A meta de vendas de cada loja, por área. O Painel mostra o quanto falta e o ritmo." },
    { el: "main form", title: "Preencha e salve", text: back },
  ],
};

function Inner({ autoStart, superadmin }: { autoStart: boolean; superadmin: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const wantTour = search.get("tour") === "1";
    const guia = search.get("guia") === "1";
    let t: number | undefined;
    if (pathname === "/admin" && (wantTour || autoStart)) {
      t = window.setTimeout(
        () =>
          runTour(staffSteps(superadmin), () => {
            if (autoStart) void finishOnboarding();
            if (wantTour) router.replace("/admin");
          }),
        700
      );
    } else if (guia && GUIDE[pathname]) {
      t = window.setTimeout(() => runTour(GUIDE[pathname]), 700);
    }
    return () => window.clearTimeout(t);
  }, [pathname, search, autoStart, superadmin, router]);
  return null;
}

/** Tour da equipe no painel (1º acesso e “Ver o tour”) e guias das telas do cadastro inicial. */
export function AdminTour(props: { autoStart: boolean; superadmin: boolean }) {
  return (
    <Suspense fallback={null}>
      <Inner {...props} />
    </Suspense>
  );
}
