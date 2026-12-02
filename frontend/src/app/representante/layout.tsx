import { RepresentativeShell } from "@/components/app/representative-shell";

export default function RepresentativeLayout({ children }: { children: React.ReactNode }) {
  return <RepresentativeShell>{children}</RepresentativeShell>;
}
