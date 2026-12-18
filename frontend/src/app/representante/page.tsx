import type { Metadata } from "next";
import { RepresentativeView } from "./representative-view";

export const metadata: Metadata = { title: "Portal do representante" };

export default function RepresentativePage() {
  return <RepresentativeView />;
}
