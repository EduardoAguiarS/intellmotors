import Link from "next/link";

type Step = 1 | 2 | 3 | 4;

/**
 * Passos do checkout. `links` torna um passo clicável (ex.: voltar ao carrinho).
 * Passos já concluídos ficam laranja; o atual em negrito.
 */
export function CheckoutSteps({ step, links = {} }: { step: Step; links?: Partial<Record<Step, string>> }) {
  const steps = ["Carrinho", "Entrega", "Pagamento", "Confirmação"];
  return (
    <nav aria-label="Etapas da compra" className="mb-5 mt-6 flex text-[13.5px]">
      {steps.map((s, i) => {
        const n = (i + 1) as Step;
        const on = n <= step;
        const href = links[n];
        const content = (
          <>
            <b className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-xs ${on ? "bg-brand text-white" : "bg-line"}`}>
              {n < step ? "✓" : n}
            </b>
            <span className={`hidden sm:inline ${href ? "underline-offset-4 group-hover:underline" : ""}`}>{s}</span>
          </>
        );
        const cls = `group flex flex-1 items-center gap-2.5 border-b-[3px] py-2.5 ${on ? "border-brand text-ink" : "border-line text-muted"} ${n === step ? "font-semibold" : ""}`;
        return href ? (
          <Link key={s} href={href} className={`${cls} hover:text-brand-700`} aria-current={n === step ? "step" : undefined}>
            {content}
          </Link>
        ) : (
          <div key={s} className={cls} aria-current={n === step ? "step" : undefined}>
            {content}
          </div>
        );
      })}
    </nav>
  );
}
