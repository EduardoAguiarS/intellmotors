import { StoreHeader } from "@/components/store/header";
import { StoreFooter, WhatsAppFloat } from "@/components/store/footer";

export default function LojaLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StoreHeader />
      <main className="min-h-[60vh]">{children}</main>
      <StoreFooter />
      <WhatsAppFloat />
    </>
  );
}
