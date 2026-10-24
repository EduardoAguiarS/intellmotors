import { PageLoader } from "@/components/page-loader";

/** Aparece entre as telas do painel (o menu lateral continua na tela). */
export default function Loading() {
  return <PageLoader minHeight="min-h-[70vh]" />;
}
