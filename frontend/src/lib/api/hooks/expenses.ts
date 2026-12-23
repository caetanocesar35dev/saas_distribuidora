"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { companyApi, storeApi } from "@/lib/api/client";
import type {
  AdvancePerson,
  EmployeeAdvance,
  EmployeeAdvanceBody,
  EmployeeAdvancesView,
  CompanyResult,
  CompanyResultQuery,
  CreateBillBody,
  CreateEmployeeCostBody,
  DailyPayment,
  DailyPaymentBody,
  DailyWorker,
  DailyWorkerBody,
  DeletedExpense,
  Employee,
  EmployeeBody,
  EmployeeCostsView,
  ExpenseValueBody,
  MemberEmployeeBody,
  MessageResponse,
  SaveFixedCostsBody,
  StoreResult,
} from "@/lib/api/types";
import { adminKeys } from "./admin";
import { cashKeys } from "./cash";

/** Tudo o que depende das despesas fica embaixo destas chaves: uma mudança recarrega o resto. */
export const expenseKeys = {
  all: ["expenses"] as const,
  companyResult: (companyId: string, from: string, to: string, storeIds = "all") =>
    ["expenses", "company", companyId, from, to, storeIds] as const,
  storeResult: (storeId: string, month: string) => ["expenses", "store", storeId, month] as const,
  employees: (companyId: string) => ["expenses", "employees", companyId] as const,
  costs: (employeeId: string) => ["expenses", "costs", employeeId] as const,
  deletedBills: (storeId: string) => ["expenses", "deleted-bills", storeId] as const,
  workers: (storeId: string) => ["expenses", "workers", storeId] as const,
  payments: (storeId: string) => ["expenses", "payments", storeId] as const,
};

function useRefresh() {
  const client = useQueryClient();
  return (companyId?: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: expenseKeys.all }),
      // A equipe mostra a função, e a assinatura, o uso do limite de funcionários.
      ...(companyId
        ? [
            client.invalidateQueries({ queryKey: adminKeys.members(companyId) }),
            client.invalidateQueries({ queryKey: adminKeys.organizations }),
          ]
        : []),
    ]);
}

// ---- Resultado do mês (só o dono) ------------------------------------------------------------

export function useStoreResult(companyId: string, storeId: string, month: string, enabled = true) {
  return useQuery({
    queryKey: expenseKeys.storeResult(storeId, month),
    queryFn: () => companyApi(companyId).get<StoreResult>(`/stores/${storeId}/result`, { month }),
    enabled,
  });
}

/** Lucro bruto e líquido da empresa num intervalo de meses (um mês: `from` = `to`) e lojas. */
export function useCompanyResult(companyId: string, filter: CompanyResultQuery, enabled = true) {
  const storeIds = filter.storeIds?.join(",");
  return useQuery({
    queryKey: expenseKeys.companyResult(companyId, filter.from, filter.to, storeIds),
    queryFn: () =>
      companyApi(companyId).get<CompanyResult>("/result", {
        from: filter.from,
        to: filter.to,
        storeIds,
      }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

// ---- Despesas (só o dono) --------------------------------------------------------------------

export function useCreateBill(companyId: string, storeId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: CreateBillBody) =>
      companyApi(companyId).post<MessageResponse>(`/stores/${storeId}/bills`, body),
    onSuccess: () => refresh(),
  });
}

export function useDeletedBills(companyId: string, storeId: string, enabled: boolean) {
  return useQuery({
    queryKey: expenseKeys.deletedBills(storeId),
    queryFn: () => companyApi(companyId).get<DeletedExpense[]>(`/stores/${storeId}/bills/deleted`),
    enabled,
  });
}

export function useSetExpenseValue(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ExpenseValueBody }) =>
      companyApi(companyId).put<MessageResponse>(`/expenses/${id}/value`, body),
    onSuccess: () => refresh(),
  });
}

export function useRenameExpense(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      companyApi(companyId).patch<MessageResponse>(`/expenses/${id}`, { name }),
    onSuccess: () => refresh(),
  });
}

export function useDeleteExpense(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => companyApi(companyId).delete<MessageResponse>(`/expenses/${id}`),
    onSuccess: () => refresh(),
  });
}

export function useRestoreExpense(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) =>
      companyApi(companyId).post<MessageResponse>(`/expenses/${id}/restore`),
    onSuccess: () => refresh(),
  });
}

// ---- Funcionários ----------------------------------------------------------------------------

/** Quem trabalha sem acesso ao sistema (dono ou gerente geral). */
export function useEmployees(companyId: string, deleted = false, enabled = true) {
  return useQuery({
    queryKey: [...expenseKeys.employees(companyId), deleted],
    queryFn: () =>
      companyApi(companyId).get<Employee[]>("/employees", { deleted: deleted || undefined }),
    enabled,
  });
}

export function useSaveEmployee(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: EmployeeBody }) =>
      id
        ? companyApi(companyId).patch<Employee>(`/employees/${id}`, body)
        : companyApi(companyId).post<Employee>("/employees", body),
    onSuccess: () => refresh(companyId),
  });
}

export function useDeleteEmployee(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => companyApi(companyId).delete<MessageResponse>(`/employees/${id}`),
    onSuccess: () => refresh(companyId),
  });
}

export function useRestoreEmployee(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => companyApi(companyId).post<Employee>(`/employees/${id}/restore`),
    onSuccess: () => refresh(companyId),
  });
}

/** Função e forma de pagamento de quem tem acesso (só o dono). Cria o cadastro se faltar. */
export function useSaveMemberEmployee(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ membershipId, body }: { membershipId: string; body: MemberEmployeeBody }) =>
      companyApi(companyId).put<Employee>(`/members/${membershipId}/employee`, body),
    onSuccess: () => refresh(companyId),
  });
}

export function useEmployeeCosts(companyId: string, employeeId: string | null, month: string) {
  return useQuery({
    queryKey: [...expenseKeys.costs(employeeId ?? ""), month],
    queryFn: () =>
      companyApi(companyId).get<EmployeeCostsView>(`/employees/${employeeId}/costs`, { month }),
    enabled: employeeId !== null,
  });
}

export function useDeletedCosts(companyId: string, employeeId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: [...expenseKeys.costs(employeeId ?? ""), "deleted"],
    queryFn: () =>
      companyApi(companyId).get<DeletedExpense[]>(`/employees/${employeeId}/costs/deleted`),
    enabled: enabled && employeeId !== null,
  });
}

/**
 * Lança um custo do funcionário. Quem tem acesso e ainda não tem cadastro de funcionário ganha um
 * na mesma ação (`membershipId` no lugar de `employeeId`).
 */
export function useAddEmployeeCost(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      employeeId,
      membershipId,
      body,
    }: {
      employeeId: string | null;
      membershipId: string | null;
      body: CreateEmployeeCostBody;
    }) => {
      const api = companyApi(companyId);
      const id =
        employeeId ?? (await api.put<Employee>(`/members/${membershipId}/employee`, {})).id;
      await api.post<MessageResponse>(`/employees/${id}/costs`, body);
      return { employeeId: id };
    },
    onSuccess: () => refresh(companyId),
  });
}

/** Salário e custos fixos de uma vez (tela única). Quem tem acesso e nada anotado ganha o cadastro. */
export function useSaveFixedCosts(companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      employeeId,
      membershipId,
      body,
    }: {
      employeeId: string | null;
      membershipId: string | null;
      body: SaveFixedCostsBody;
    }) => {
      const api = companyApi(companyId);
      const id =
        employeeId ?? (await api.put<Employee>(`/members/${membershipId}/employee`, {})).id;
      await api.put<MessageResponse>(`/employees/${id}/costs`, body);
      return { employeeId: id };
    },
    onSuccess: () => refresh(companyId),
  });
}

// ---- Diárias (gerente ou dono) ---------------------------------------------------------------

export function useDailyWorkers(storeId: string, deleted = false, enabled = true) {
  return useQuery({
    queryKey: [...expenseKeys.workers(storeId), deleted],
    queryFn: () =>
      storeApi(storeId).get<DailyWorker[]>("/daily-workers", { deleted: deleted || undefined }),
    enabled,
  });
}

export function useSaveDailyWorker(storeId: string, companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: DailyWorkerBody }) =>
      id
        ? storeApi(storeId).patch<Employee>(`/daily-workers/${id}`, body)
        : storeApi(storeId).post<Employee>("/daily-workers", body),
    onSuccess: () => refresh(companyId),
  });
}

export function useDeleteDailyWorker(storeId: string, companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => storeApi(storeId).delete<MessageResponse>(`/daily-workers/${id}`),
    onSuccess: () => refresh(companyId),
  });
}

export function useRestoreDailyWorker(storeId: string, companyId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => storeApi(storeId).post<Employee>(`/daily-workers/${id}/restore`),
    onSuccess: () => refresh(companyId),
  });
}

export function useDailyPayments(storeId: string, month: string, deleted = false, enabled = true) {
  return useQuery({
    queryKey: [...expenseKeys.payments(storeId), month, deleted],
    queryFn: () =>
      storeApi(storeId).get<DailyPayment[]>("/daily-payments", {
        month,
        deleted: deleted || undefined,
      }),
    enabled,
  });
}

/** A diária paga com o dinheiro da gaveta mexe no caixa. */
function useRefreshWithCash(storeId: string) {
  const client = useQueryClient();
  const refresh = useRefresh();
  return () =>
    Promise.all([refresh(), client.invalidateQueries({ queryKey: cashKeys.all(storeId) })]);
}

export function useCreateDailyPayment(storeId: string) {
  const refresh = useRefreshWithCash(storeId);
  return useMutation({
    mutationFn: (body: DailyPaymentBody) =>
      storeApi(storeId).post<DailyPayment>("/daily-payments", body),
    onSuccess: refresh,
  });
}

export function useCancelDailyPayment(storeId: string) {
  const refresh = useRefreshWithCash(storeId);
  return useMutation({
    mutationFn: (id: string) => storeApi(storeId).delete<MessageResponse>(`/daily-payments/${id}`),
    onSuccess: refresh,
  });
}

export function useRestoreDailyPayment(storeId: string) {
  const refresh = useRefreshWithCash(storeId);
  return useMutation({
    mutationFn: (id: string) =>
      storeApi(storeId).post<MessageResponse>(`/daily-payments/${id}/restore`),
    onSuccess: refresh,
  });
}

// ---- Vales e empréstimos (gerente ou dono) ---------------------------------------------------

export const advanceKeys = {
  all: ["advances"] as const,
  people: (storeId: string) => ["advances", "people", storeId] as const,
  list: (storeId: string, month: string, deleted: boolean) =>
    ["advances", "list", storeId, month, deleted] as const,
  employee: (employeeId: string) => ["advances", "employee", employeeId] as const,
};

export function useAdvancePeople(storeId: string, enabled = true) {
  return useQuery({
    queryKey: advanceKeys.people(storeId),
    queryFn: () => storeApi(storeId).get<AdvancePerson[]>("/advance-people"),
    enabled,
  });
}

export function useAdvances(storeId: string, month: string, deleted = false, enabled = true) {
  return useQuery({
    queryKey: advanceKeys.list(storeId, month, deleted),
    queryFn: () =>
      storeApi(storeId).get<EmployeeAdvance[]>("/advances", {
        month,
        deleted: deleted || undefined,
      }),
    enabled,
  });
}

/** Tudo de uma pessoa, em todas as lojas (só o dono). */
export function useEmployeeAdvances(companyId: string, employeeId: string | null) {
  return useQuery({
    queryKey: advanceKeys.employee(employeeId ?? ""),
    queryFn: () =>
      companyApi(companyId).get<EmployeeAdvancesView>(`/employees/${employeeId}/advances`),
    enabled: employeeId !== null,
  });
}

/** Recarrega os vales, o caixa da loja e (no 1º vale de quem tem acesso) a equipe e os custos. */
function useRefreshAdvances() {
  const client = useQueryClient();
  const refresh = useRefresh();
  return (storeId: string) =>
    Promise.all([
      refresh(),
      client.invalidateQueries({ queryKey: advanceKeys.all }),
      client.invalidateQueries({ queryKey: cashKeys.all(storeId) }),
    ]);
}

export function useCreateAdvance() {
  const refresh = useRefreshAdvances();
  return useMutation({
    mutationFn: ({ storeId, body }: { storeId: string; body: EmployeeAdvanceBody }) =>
      storeApi(storeId).post<EmployeeAdvance>("/advances", body),
    onSuccess: (_, { storeId }) => refresh(storeId),
  });
}

export function useCancelAdvance() {
  const refresh = useRefreshAdvances();
  return useMutation({
    mutationFn: ({ storeId, id }: { storeId: string; id: string }) =>
      storeApi(storeId).delete<MessageResponse>(`/advances/${id}`),
    onSuccess: (_, { storeId }) => refresh(storeId),
  });
}

export function useRestoreAdvance() {
  const refresh = useRefreshAdvances();
  return useMutation({
    mutationFn: ({ storeId, id }: { storeId: string; id: string }) =>
      storeApi(storeId).post<MessageResponse>(`/advances/${id}/restore`),
    onSuccess: (_, { storeId }) => refresh(storeId),
  });
}
