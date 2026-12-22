import type { Metadata } from "next";
import { QuoteDetailView } from "./quote-detail-view";

export const metadata: Metadata = { title: "Orçamento" };

export default async function QuoteDetailPage({
  params,
}: PageProps<"/loja/[storeId]/orcamentos/[quoteId]">) {
  const { quoteId } = await params;
  return <QuoteDetailView quoteId={quoteId} />;
}
