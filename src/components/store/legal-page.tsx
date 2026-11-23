import Link from "next/link";
import type { Metadata } from "next";
import { LEGAL, legalPage, type LegalSlug } from "@/lib/legal";

/* Página legal do site (privacidade, termos, trocas, garantia). O texto vem de docs/legal/ (src/lib/legal.ts). */

export function legalMetadata(slug: LegalSlug): Metadata {
  return { title: LEGAL[slug].title, alternates: { canonical: LEGAL[slug].path } };
}

const prose = [
  "text-[15px] leading-relaxed text-ink-2 [&>:first-child]:mt-0",
  "[&_h2]:font-display [&_h2]:mt-10 [&_h2]:text-[22px] [&_h2]:font-semibold [&_h2]:leading-tight [&_h2]:text-ink",
  "[&_h3]:mt-6 [&_h3]:text-[17px] [&_h3]:font-semibold [&_h3]:text-ink",
  "[&_p]:mt-3 [&_strong]:font-semibold [&_strong]:text-ink",
  "[&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mt-1.5",
  "[&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline",
  "[&_table]:mt-4 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:text-[14px]",
  "[&_th]:border-b [&_th]:border-line [&_th]:p-2 [&_th]:text-left [&_th]:font-semibold [&_th]:text-ink",
  "[&_td]:border-b [&_td]:border-line-2 [&_td]:p-2 [&_td]:align-top",
  "[&_blockquote]:mt-4 [&_blockquote]:rounded-2xl [&_blockquote]:bg-bg [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:text-[13.5px]",
].join(" ");

const others: LegalSlug[] = ["privacidade", "termos", "trocas", "garantia"];

export async function LegalPage({ slug }: { slug: LegalSlug }) {
  const { title, version, html } = await legalPage(slug);
  return (
    <div className="mx-auto max-w-[820px] px-6">
      <div className="mt-6 text-[13px] text-muted">
        <Link href="/" className="hover:text-ink">Início</Link> › {title}
      </div>

      <h1 className="font-display mt-4 text-[clamp(28px,3.4vw,38px)] font-semibold leading-tight">{title}</h1>
      {version.text && <p className="mt-2 text-[13px] text-muted">{version.text}</p>}

      {version.draft && (
        <p className="mt-4 rounded-2xl bg-amber/10 px-4 py-3 text-[13.5px] text-ink-2">
          ⚠️ <b>Rascunho em revisão.</b> Este texto ainda está sendo revisado e pode mudar antes da versão oficial.
        </p>
      )}

      <div className={`mt-6 rounded-[28px] bg-white px-6 py-4 sm:px-10 sm:py-8 ${prose}`} dangerouslySetInnerHTML={{ __html: html }} />

      <nav className="mt-8 flex flex-wrap gap-2 text-[14px]">
        {others
          .filter((s) => s !== slug)
          .map((s) => (
            <Link key={s} href={LEGAL[s].path} className="rounded-full border border-line px-4 py-2 font-medium transition hover:shadow-md">
              {LEGAL[s].title}
            </Link>
          ))}
      </nav>
    </div>
  );
}
