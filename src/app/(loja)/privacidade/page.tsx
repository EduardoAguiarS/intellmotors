import { LegalPage, legalMetadata } from "@/components/store/legal-page";

// Texto em docs/legal/ (ROADMAP F1). Para mudar o texto, edite o arquivo .md e aumente a versão no topo.
export const metadata = legalMetadata("privacidade");

export default function Page() {
  return <LegalPage slug="privacidade" />;
}
