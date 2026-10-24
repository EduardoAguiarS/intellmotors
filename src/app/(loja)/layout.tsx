import { StoreHeader } from "@/components/store/header";
import { StoreFooter } from "@/components/store/footer";
import { WhatsAppFloat } from "@/components/store/whatsapp-float";
import { getOwner } from "@/lib/settings";

export default async function LojaLayout({ children }: { children: React.ReactNode }) {
  const owner = await getOwner();
  return (
    <>
      <StoreHeader />
      <main className="min-h-[60vh]">{children}</main>
      <StoreFooter />
      <WhatsAppFloat photo={owner.photo} name={owner.name} />
    </>
  );
}
