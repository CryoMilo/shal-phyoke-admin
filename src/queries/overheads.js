import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/overheads";
import { showToast } from "../utils/toastUtils";

export const overheadKeys = { month: (m) => ["overheads2", "month", m], unpaid: ["overheads2", "unpaid"] };

export const useOverheadMonth = (month) => useQuery({ queryKey: overheadKeys.month(month), queryFn: () => api.getOverheadMonth(month), staleTime: 60_000 });
export const useUnpaidOverheads = (enabled = true) =>
	useQuery({ queryKey: overheadKeys.unpaid, queryFn: api.countUnpaidOverheads, enabled, staleTime: 5 * 60_000 });

const useWrite = (mutationFn, success) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: () => {
			if (success) showToast.success(success);
			return client.invalidateQueries({ queryKey: ["overheads2"] });
		},
	});
};

export const useSetEstimate = () => useWrite(({ id, estimate }) => api.setEstimate(id, estimate));
export const useAddLine = () => useWrite(api.addLine, "Category added");
export const useAddRecord = () => useWrite(api.addRecord, "Record saved");
export const useUpdateRecord = () => useWrite(api.updateRecord, "Saved");
export const useMarkPaid = () => useWrite(({ id, paidDate }) => api.markPaid(id, paidDate), "Marked paid");
export const useDeleteRecord = () => useWrite(api.deleteRecord, "Record deleted");
