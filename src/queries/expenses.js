import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/expenses";
import { showToast } from "../utils/toastUtils";

// Only our own writes change these, and they refresh them.
const FIVE_MIN = 300_000;

export const expenseKeys = {
	all: ["expenses"],
	range: (from, to) => ["expenses", from, to],
	suggestions: ["expenses", "suggestions"],
	overheads: (month) => ["overheads", month],
};

export const useExpensesBetween = (from, to) =>
	useQuery({ queryKey: expenseKeys.range(from, to), queryFn: () => api.listExpensesBetween(from, to), staleTime: FIVE_MIN });

export const useExpenseSuggestions = () =>
	useQuery({ queryKey: expenseKeys.suggestions, queryFn: api.expenseSuggestions, staleTime: FIVE_MIN });

export const useOverheads = (month) =>
	useQuery({ queryKey: expenseKeys.overheads(month), queryFn: () => api.listOverheadsForMonth(month), staleTime: FIVE_MIN });

// Expenses and overheads also feed the dashboard.
const useWrite = (mutationFn, area, success) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: (data, vars) => {
			if (success) showToast.success(typeof success === "function" ? success(data, vars) : success);
			client.invalidateQueries({ queryKey: ["dashboard"] });
			return client.invalidateQueries({ queryKey: [area] });
		},
	});
};

export const useAddExpense = () => useWrite(api.addExpense, "expenses", "Expense added");
export const useUpdateExpense = () => useWrite(({ id, expense }) => api.updateExpense(id, expense), "expenses", "Expense saved");
export const useDeleteExpense = () => useWrite(api.deleteExpense, "expenses", "Expense deleted");

export const useAddOverhead = () => useWrite(api.addOverhead, "overheads");
export const useSetOverheadPaid = () =>
	useWrite(({ id, paid }) => api.setOverheadPaid(id, paid), "overheads", (_d, { paid }) => (paid ? "Marked as paid" : "Marked as unpaid"));
export const useDeleteOverhead = () => useWrite(api.deleteOverhead, "overheads", "Overhead deleted successfully");
export const useDuplicateOverheads = () => useWrite(api.duplicateRecurringOverheads, "overheads");
