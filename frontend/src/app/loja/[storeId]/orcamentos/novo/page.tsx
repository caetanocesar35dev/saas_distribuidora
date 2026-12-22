import type { Metadata } from "next";
import { QuoteEditorView } from "../quote-editor-view";

export const metadata: Metadata = { title: "Novo orçamento" };

export default function NewQuotePage() {
  return <QuoteEditorView />;
}
