import type { Metadata } from "next";
import { PageGuard } from "@/components/app/guards";
import { TransferView } from "./transfer-view";

export const metadata: Metadata = { title: "Transferir para outra loja" };

/** Transferência de estoque entre lojas: gerente ou dono nas duas lojas (decisão do usuário). */
export default function TransferPage() {
  return (
    <PageGuard min="MANAGER">
      <TransferView />
    </PageGuard>
  );
}
