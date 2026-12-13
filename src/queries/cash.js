import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/cash";
import { showToast } from "../utils/toastUtils";

export const cashKeys = { next: ["cash", "next"], today: ["cash", "today"], settings: ["cash", "settings"], range: (from, to) => ["cash", "range", from, to] };

// Checked once a minute so the reminder dot appears on time.
export const useCashNextStep = (enabled = true) =>
	useQuery({ queryKey: cashKeys.next, queryFn: api.cashNextStep, enabled, refetchInterval: 60_000, staleTime: 30_000 });

export const useCashRange = (from, to) =>
	useQuery({ queryKey: cashKeys.range(from, to), queryFn: () => api.getCashRange(from, to), staleTime: 60_000 });

const useWrite = (mutationFn, success) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: () => {
			if (success) showToast.success(success);
			return client.invalidateQueries({ queryKey: ["cash"] });
		},
	});
};

export const useRecordCashCount = () => useWrite(api.recordCashCount);
export const useUpdateCashRecord = () => useWrite(({ id, ...v }) => api.updateCashRecord(id, v), "Saved");
export const useReprintCashSlip = () => useWrite(api.reprintCashSlip, "Slip sent to the printer");
export const useRecordBagCheck = () => useWrite(api.recordBagCheck, "Bag count saved");
export const useCashSettings = () => useQuery({ queryKey: cashKeys.settings, queryFn: api.getCashSettings, staleTime: 5 * 60_000 });
export const useSaveCashSettings = () => useWrite(api.saveCashSettings, "Saved");
export const useTodaysCounts = () => useQuery({ queryKey: cashKeys.today, queryFn: api.getTodaysCounts, refetchInterval: 60_000 });
export const useUndoCashCount = () => useWrite(api.undoCashCount, "Count undone");
export const useFixCashCount = () => useWrite(api.fixCashCount, "Count fixed");
