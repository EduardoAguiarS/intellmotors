import { describe, expect, it } from "vitest";
import { answerText, questionsFor, readAnswers, readKwh, readMoneyCents, type SolarQuestion } from "@/lib/solar";

// Orçamento de energia solar (ROADMAP B1): perguntas por tipo de cliente e conferência das respostas

const q = (id: string, o: Partial<SolarQuestion>): SolarQuestion => ({
  id, label: id, help: null, kind: "text", options: [], required: false, audience: [], sort_order: 0, active: true, ...o,
});

const telhado = q("telhado", { kind: "choice", options: ["Cerâmica", "Laje"], required: true, sort_order: 10 });
const objetivo = q("objetivo", { kind: "multi", options: ["Conta", "Ar", "Bomba"], sort_order: 20 });
const temAr = q("temAr", { kind: "yes_no", sort_order: 30 });
const quantos = q("quantos", { kind: "number", sort_order: 40 });
const bomba = q("bomba", { kind: "yes_no", audience: ["rural"], sort_order: 50 });
const desligada = q("desligada", { active: false });
const todas = [quantos, bomba, telhado, desligada, objetivo, temAr];

describe("questionsFor", () => {
  it("casa: só as perguntas para todos, na ordem do painel, sem as desligadas", () => {
    expect(questionsFor(todas, "residencial").map((x) => x.id)).toEqual(["telhado", "objetivo", "temAr", "quantos"]);
  });
  it("rural: inclui a pergunta só de rural", () => {
    expect(questionsFor(todas, "rural").map((x) => x.id)).toContain("bomba");
  });
});

describe("readAnswers", () => {
  it("lê os 5 tipos de resposta", () => {
    const r = readAnswers(todas, "rural", { telhado: "Laje", objetivo: ["Ar", "Bomba", "Ar"], temAr: "nao", quantos: "2", bomba: "sim" });
    expect(r.errors).toEqual([]);
    expect(r.answers.map((a) => [a.question_id, a.value])).toEqual([
      ["telhado", "Laje"],
      ["objetivo", ["Ar", "Bomba"]],
      ["temAr", false],
      ["quantos", 2],
      ["bomba", true],
    ]);
  });
  it("pergunta obrigatória sem resposta vira erro", () => {
    expect(readAnswers(todas, "residencial", {}).errors).toEqual(["Responda: telhado"]);
  });
  it("ignora opção que não existe e pergunta de outro tipo de cliente", () => {
    const r = readAnswers(todas, "residencial", { telhado: "Palha", bomba: "sim" });
    expect(r.errors).toEqual(["Responda: telhado"]);
    expect(r.answers.find((a) => a.question_id === "bomba")).toBeUndefined();
  });
  it("número precisa ser inteiro e dentro do limite", () => {
    expect(readAnswers(todas, "residencial", { telhado: "Laje", quantos: "2,5" }).errors).toEqual(["quantos: informe um número inteiro"]);
    expect(readAnswers(todas, "residencial", { telhado: "Laje", quantos: "-1" }).errors).toHaveLength(1);
  });
  it("texto das respostas para a tela e o WhatsApp", () => {
    const r = readAnswers(todas, "residencial", { telhado: "Laje", objetivo: ["Conta", "Ar"], temAr: "sim" });
    expect(r.answers.map(answerText)).toEqual(["Laje", "Conta, Ar", "Sim"]);
  });
});

describe("consumo e valor da conta", () => {
  it("consumo em kWh", () => {
    expect(readKwh("350 kWh")).toBe(350);
    expect(readKwh("")).toBeNull();
    expect(readKwh("0")).toBeNull();
  });
  it("valor em reais vira centavos", () => {
    expect(readMoneyCents("R$ 450")).toBe(45000);
    expect(readMoneyCents("450,50")).toBe(45050);
    expect(readMoneyCents("1.234,56")).toBe(123456);
    expect(readMoneyCents("1.200")).toBe(120000);
    expect(readMoneyCents("0,50")).toBeNull();
    expect(readMoneyCents("abc")).toBeNull();
  });
});
