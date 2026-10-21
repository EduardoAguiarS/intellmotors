export function CheckoutSteps({ step }: { step: 1 | 2 | 3 | 4 }) {
  const steps = ["Carrinho", "Entrega", "Pagamento", "Confirmação"];
  return (
    <div className="mb-5 mt-6 flex text-[13.5px]">
      {steps.map((s, i) => {
        const on = i + 1 <= step;
        return (
          <div
            key={s}
            className={`flex flex-1 items-center gap-2.5 border-b-[3px] py-2.5 ${on ? "border-brand font-semibold text-ink" : "border-line text-muted"}`}
          >
            <b className={`flex h-[26px] w-[26px] items-center justify-center rounded-full text-xs ${on ? "bg-brand text-white" : "bg-line"}`}>
              {i + 1}
            </b>
            <span className="hidden sm:inline">{s}</span>
          </div>
        );
      })}
    </div>
  );
}
