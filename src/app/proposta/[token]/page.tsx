import { notFound } from "next/navigation";
import { loadProposal } from "@/lib/proposal-data";
import { ProposalScreen } from "../proposal-screen";

export const metadata = { title: "Proposta de energia solar", robots: { index: false, follow: false } };

/** Proposta para o cliente (link do WhatsApp ou QR), pelo código secreto do orçamento. */
export default async function PropostaPublicaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await loadProposal({ token });
  if (!p) notFound();
  return <ProposalScreen p={p} />;
}
