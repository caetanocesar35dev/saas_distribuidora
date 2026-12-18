import type { Metadata } from "next";
import { SaleDetailView } from "./sale-detail-view";

export const metadata: Metadata = { title: "Detalhe da venda" };

export default async function SaleDetailPage({
  params,
  searchParams,
}: PageProps<"/loja/[storeId]/vendas/[saleId]">) {
  const { saleId } = await params;
  const { nova } = await searchParams;
  return <SaleDetailView saleId={saleId} justSold={nova === "1"} />;
}
