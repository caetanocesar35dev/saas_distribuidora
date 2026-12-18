import { describe, expect, it } from "vitest";
import type { Membership } from "@/lib/api/types";
import { hasReadOnly } from "./queries";

const membership = (accessMode: "FULL" | "GRACE" | "READ_ONLY") =>
  ({ subscription: { accessMode } }) as unknown as Membership;

describe("conferência da assinatura bloqueada", () => {
  it("confere com frequência só enquanto alguma conta está em somente leitura", () => {
    expect(hasReadOnly(undefined)).toBe(false);
    expect(hasReadOnly([])).toBe(false);
    expect(hasReadOnly([membership("FULL"), membership("GRACE")])).toBe(false);
    expect(hasReadOnly([membership("FULL"), membership("READ_ONLY")])).toBe(true);
  });
});
