import { describe, expect, it } from "vitest";
import { supplierBody, supplierProblems, type SupplierDraft } from "./supplier-form";

const empty: SupplierDraft = { name: "", cnpj: "", phone: "", contactName: "", notes: "" };

describe("cadastro do fornecedor", () => {
  it("só o nome é obrigatório; CNPJ e telefone preenchidos precisam ser válidos", () => {
    expect(supplierProblems(empty)).toEqual({ name: "Informe o nome do fornecedor." });
    expect(supplierProblems({ ...empty, name: "Ambev" })).toEqual({});
    const bad = supplierProblems({
      ...empty,
      name: "Ambev",
      cnpj: "11.111.111/1111-11",
      phone: "(81) 123",
    });
    expect(Object.keys(bad).sort()).toEqual(["cnpj", "phone"]);
    expect(
      supplierProblems({
        ...empty,
        name: "Ambev",
        cnpj: "07.526.557/0001-00",
        phone: "(81) 3333-4444",
      }),
    ).toEqual({});
  });

  it("novo manda só o preenchido; edição manda vazio para apagar; CNPJ e telefone sem máscara", () => {
    const draft = {
      ...empty,
      name: " Ambev ",
      cnpj: "07.526.557/0001-00",
      phone: "(81) 3333-4444",
    };
    expect(supplierBody(draft, false)).toEqual({
      name: "Ambev",
      cnpj: "07526557000100",
      phone: "8133334444",
      contactName: undefined,
      notes: undefined,
    });
    expect(supplierBody({ ...draft, phone: "" }, true)).toEqual({
      name: "Ambev",
      cnpj: "07526557000100",
      phone: "",
      contactName: "",
      notes: "",
    });
  });
});
