import type { Metadata } from "next";
import { PageGuard } from "@/components/app/guards";
import { ExpensesView } from "./expenses-view";

export const metadata: Metadata = { title: "Despesas" };

/** O dono vê tudo; o gerente, só as diárias (decisão do usuário, 2026-12-02). */
export default function ExpensesPage() {
  return (
    <PageGuard min="MANAGER">
      <ExpensesView />
    </PageGuard>
  );
}
