/*
 * Energia solar: orçamento pelo site (ROADMAP B1). Arquivo puro (servidor e navegador).
 * Rótulos, perguntas por tipo de cliente e conferência das respostas (o servidor confere de novo ao gravar).
 */

export type SolarCustomerType = "residencial" | "comercial" | "rural" | "industrial";
export type SolarQuoteStatus = "new" | "analyzing" | "sent" | "won" | "lost";
export type SolarQuestionKind = "choice" | "multi" | "yes_no" | "number" | "text";

export const SOLAR_CUSTOMER_TYPES: { id: SolarCustomerType; label: string; icon: string }[] = [
  { id: "residencial", label: "Casa", icon: "🏠" },
  { id: "comercial", label: "Comércio", icon: "🏪" },
  { id: "rural", label: "Propriedade rural", icon: "🌾" },
  { id: "industrial", label: "Indústria", icon: "🏭" },
];

export const SOLAR_STATUS: Record<SolarQuoteStatus, { label: string; tone: "warn" | "info" | "ok" | "muted" }> = {
  new: { label: "Novo", tone: "warn" },
  analyzing: { label: "Em análise", tone: "info" },
  sent: { label: "Orçamento enviado", tone: "info" },
  won: { label: "Fechado", tone: "ok" },
  lost: { label: "Não fechou", tone: "muted" },
};

export const QUESTION_KINDS: { id: SolarQuestionKind; label: string; hint: string }[] = [
  { id: "choice", label: "Escolha uma opção", hint: "Ex.: tipo de telhado." },
  { id: "multi", label: "Várias escolhas", hint: "Ex.: quais aparelhos quer ligar." },
  { id: "yes_no", label: "Sim ou não", hint: "Ex.: já tem ar-condicionado?" },
  { id: "number", label: "Número", hint: "Ex.: quantos ar-condicionados." },
  { id: "text", label: "Texto livre", hint: "Ex.: conte o que você precisa." },
];

export type SolarQuestion = {
  id: string;
  label: string;
  help: string | null;
  kind: SolarQuestionKind;
  options: string[];
  required: boolean;
  audience: SolarCustomerType[];
  sort_order: number;
  active: boolean;
};

/** Resposta guardada no pedido: cópia do texto da pergunta + valor. */
export type SolarAnswer = { question_id: string; label: string; kind: SolarQuestionKind; value: string | string[] | number | boolean };

export const MAX_NUMBER_ANSWER = 100000;
export const MAX_TEXT_ANSWER = 1000;
/** Conta de luz: foto (jpg, png, webp) ou PDF; até 10 MB (foto é reduzida no aparelho antes de enviar). */
export const MAX_BILL_BYTES = 10 * 1024 * 1024;
export const BILL_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
/** Limite de pedidos pelo mesmo WhatsApp em 24 h (contra envio repetido). */
export const MAX_QUOTES_PER_DAY = 3;

/** Perguntas que aparecem para um tipo de cliente (ativas; público vazio = todos), na ordem do painel. */
export function questionsFor(all: SolarQuestion[], type: SolarCustomerType | null): SolarQuestion[] {
  return all
    .filter((q) => q.active && (q.audience.length === 0 || (type !== null && q.audience.includes(type))))
    .sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label));
}

type Raw = Record<string, string | string[] | undefined>;

/**
 * Confere as respostas do formulário (chave = id da pergunta). Ignora perguntas que não são do tipo de cliente
 * e valores fora das opções. Retorna as respostas limpas e a lista de erros para mostrar ao cliente.
 */
export function readAnswers(all: SolarQuestion[], type: SolarCustomerType, raw: Raw): { answers: SolarAnswer[]; errors: string[] } {
  const answers: SolarAnswer[] = [];
  const errors: string[] = [];
  for (const q of questionsFor(all, type)) {
    const r = raw[q.id];
    const list = (Array.isArray(r) ? r : r === undefined ? [] : [r]).map((s) => String(s).trim()).filter(Boolean);
    const push = (value: SolarAnswer["value"]) => answers.push({ question_id: q.id, label: q.label, kind: q.kind, value });
    const missing = () => q.required && errors.push(`Responda: ${q.label}`);

    if (q.kind === "choice") {
      const v = list.find((x) => q.options.includes(x));
      if (v) push(v);
      else missing();
    } else if (q.kind === "multi") {
      const v = [...new Set(list.filter((x) => q.options.includes(x)))];
      if (v.length) push(v);
      else missing();
    } else if (q.kind === "yes_no") {
      if (list[0] === "sim") push(true);
      else if (list[0] === "nao") push(false);
      else missing();
    } else if (q.kind === "number") {
      if (!list.length) missing();
      else {
        const n = Number(list[0].replace(",", "."));
        if (!Number.isInteger(n) || n < 0 || n > MAX_NUMBER_ANSWER) errors.push(`${q.label}: informe um número inteiro`);
        else push(n);
      }
    } else {
      const v = list.join(" ").slice(0, MAX_TEXT_ANSWER);
      if (v) push(v);
      else missing();
    }
  }
  return { answers, errors };
}

/** Texto da resposta para a tela e para o WhatsApp. */
export function answerText(a: SolarAnswer): string {
  if (typeof a.value === "boolean") return a.value ? "Sim" : "Não";
  if (Array.isArray(a.value)) return a.value.join(", ");
  return String(a.value);
}

/** "350" / "R$ 450" digitado pelo cliente → número inteiro (kWh) ou centavos; inválido → null. */
export function readKwh(s: string | null | undefined): number | null {
  const n = Number(String(s ?? "").replace(/[^\d]/g, ""));
  return Number.isInteger(n) && n >= 1 && n <= 1000000 ? n : null;
}

export function readMoneyCents(s: string | null | undefined): number | null {
  const t = String(s ?? "").replace(/[^\d,.]/g, "");
  if (!t) return null;
  // "1.234,56" → 1234.56 ; "450" → 450 ; "450,5" → 450.5
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/\.(?=\d{3}(\D|$))/g, ""));
  if (!Number.isFinite(n)) return null;
  const cents = Math.round(n * 100);
  return cents >= 100 && cents <= 100000000 ? cents : null;
}
