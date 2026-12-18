import type { Metadata } from "next";
import { ForcedChangeForm } from "./forced-change-form";

export const metadata: Metadata = {
  title: "Crie uma senha nova",
  robots: { index: false, follow: false },
};

export default function ForcedChangePage() {
  return <ForcedChangeForm />;
}
