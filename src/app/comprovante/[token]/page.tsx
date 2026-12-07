import { notFound } from "next/navigation";
import { loadOrderReceipt, loadSolarReceipt } from "@/lib/receipt-data";
import { ReceiptScreen } from "@/app/recibo/receipt-screen";

export const metadata = { title: "Comprovante de venda", robots: { index: false, follow: false } };

/** Comprovante digital do cliente (0071): aberto pelo QR code do recibo de papel ou pelo link do WhatsApp. */
export default async function ComprovantePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = (await loadOrderReceipt({ token }, true)) ?? (await loadSolarReceipt({ token }));
  if (!r) notFound();
  return <ReceiptScreen r={r} />;
}
