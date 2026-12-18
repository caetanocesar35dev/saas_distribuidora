import type { Metadata } from "next";
import { CommissionsView } from "./commissions-view";

export const metadata: Metadata = { title: "Comissões" };

export default function CommissionsPage() {
  return <CommissionsView />;
}
