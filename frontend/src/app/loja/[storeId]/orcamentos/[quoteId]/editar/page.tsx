import type { Metadata } from "next";
import { QuoteEditorView } from "../../quote-editor-view";

export const metadata: Metadata = { title: "Alterar orçamento" };

export default async function EditQuotePage({
  params,
}: PageProps<"/loja/[storeId]/orcamentos/[quoteId]/editar">) {
  const { quoteId } = await params;
  return <QuoteEditorView quoteId={quoteId} />;
}
