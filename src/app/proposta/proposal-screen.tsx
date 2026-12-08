import { ProposalPaper } from "./proposal-paper";
import { PrintBar } from "@/app/recibo/print-bar";
import type { Proposal } from "@/lib/proposal-data";

const PRINT = "@media print { .no-print { display: none !important; } html, body { background: #fff !important; } @page { size: A4; margin: 12mm; } }";

function whatsapp(p: Proposal) {
  const d = (p.client.whatsapp ?? "").replace(/\D/g, "");
  const to = d ? (d.startsWith("55") ? d : `55${d}`) : "";
  const first = p.client.name.trim().split(/\s+/)[0];
  const text = `Olá, ${first}! Segue a proposta do seu sistema de energia solar (${p.code}) da ${p.store.legalName}: ${p.link}`;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

/** Tela da proposta: equipe (voltar e WhatsApp) ou cliente (só imprimir). */
export function ProposalScreen({ p, back }: { p: Proposal; back?: string }) {
  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <style>{PRINT}</style>
      <PrintBar back={back} whatsapp={back ? whatsapp(p) : null} />
      <ProposalPaper p={p} />
    </main>
  );
}
