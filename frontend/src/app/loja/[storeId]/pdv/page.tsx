import type { Metadata } from "next";
import { PosView } from "./pos-view";

export const metadata: Metadata = { title: "Vender" };

/** `?orcamento=<id>`: o orçamento vira venda (o carrinho já vem preenchido). */
export default async function PosPage({ searchParams }: PageProps<"/loja/[storeId]/pdv">) {
  const { orcamento } = await searchParams;
  return <PosView quoteId={typeof orcamento === "string" ? orcamento : undefined} />;
}
