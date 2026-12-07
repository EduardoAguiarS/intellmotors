import { ReceiptPaper } from "@/components/receipt-paper";
import { whatsappShare, type LoadedReceipt } from "@/lib/receipt-data";
import { PrintBar } from "./print-bar";
import { PRINT_CSS } from "./receipt-utils";

/** Tela do recibo: equipe (com Voltar e WhatsApp) ou cliente (só imprimir). */
export function ReceiptScreen({ r, back }: { r: LoadedReceipt; back?: string }) {
  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <style>{PRINT_CSS}</style>
      <PrintBar back={back} whatsapp={back ? whatsappShare(r) : null} />
      <ReceiptPaper d={{ ...r.data, qrSvg: r.qrSvg }} />
    </main>
  );
}
