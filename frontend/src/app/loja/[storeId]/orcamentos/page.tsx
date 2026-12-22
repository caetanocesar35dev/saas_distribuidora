import type { Metadata } from "next";
import { QuotesView } from "./quotes-view";

export const metadata: Metadata = { title: "Orçamentos" };

export default function QuotesPage() {
  return <QuotesView />;
}
