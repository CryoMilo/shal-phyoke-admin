import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/closing";
import { showToast } from "../utils/toastUtils";

const KEY = ["closing"];
const ITEMS = [...KEY, "items"];
const sheetKey = (day) => [...KEY, "sheet", day ?? "today"];

// staleTime 0: the app's numbers move with every sale.
export const useClosingSheet = (day) => useQuery({ queryKey: sheetKey(day), queryFn: () => api.closingSheet(day), staleTime: 0 });
export const useClosingReports = (from, to) => useQuery({ queryKey: [...KEY, "reports", from, to], queryFn: () => api.listClosingReports(from, to) });
export const useClosingItems = () => useQuery({ queryKey: ITEMS, queryFn: api.listClosingItems });

export const useSaveClosing = (day) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: api.saveClosing,
		onSuccess: (sheet) => {
			client.setQueryData(sheetKey(day), sheet);
			client.invalidateQueries({ queryKey: [...KEY, "reports"] });
			showToast.success("Saved");
		},
	});
};

// rows: whole items (a new one without its id). The list shows the change at once and goes back if it fails.
export const useSaveClosingItems = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: api.saveClosingItems,
		onMutate: async (rows) => {
			await client.cancelQueries({ queryKey: ITEMS });
			const before = client.getQueryData(ITEMS);
			client.setQueryData(ITEMS, (list = []) => list.map((i) => rows.find((r) => r.id === i.id) ?? i).sort((a, b) => a.position - b.position));
			return { before };
		},
		onError: (_e, _rows, ctx) => client.setQueryData(ITEMS, ctx?.before),
		onSettled: () => client.invalidateQueries({ queryKey: KEY }),
	});
};
