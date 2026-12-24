import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/penalties";
import { showToast } from "../utils/toastUtils";

const MINUTE = 60_000;
export const useMistakes = (month) => useQuery({ queryKey: ["mistakes", "month", month], queryFn: () => api.listMistakes(month) });
export const useMistakeShares = (month) => useQuery({ queryKey: ["mistakes", "shares", month], queryFn: () => api.listMistakeShares(month) });
export const usePersonMistakes = (id) => useQuery({ queryKey: ["mistakes", "person", id], queryFn: () => api.listPersonMistakes(id), enabled: !!id });
// Under "checkIns": a decided or added time changes lateness too.
export const useLateness = () => useQuery({ queryKey: ["checkIns", "lateness"], queryFn: api.getLateness, refetchInterval: MINUTE });
// No retries: checking out waits for this answer, and works without it.
export const useMyLateness = () => useQuery({ queryKey: ["checkIns", "myLateness"], queryFn: api.myLateness, staleTime: 0, retry: false });

const useWrite = (mutationFn, success, keys) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: (_data, vars) => showToast.success(typeof success === "function" ? success(vars) : success),
		onSettled: () => Promise.all(keys.map((k) => client.invalidateQueries({ queryKey: [k] }))),
	});
};
export const useSaveMistake = () => useWrite(api.saveMistake, "Mistake saved", ["mistakes", "payslips"]);
export const useDeleteMistake = () => useWrite(api.deleteMistake, "Mistake deleted", ["mistakes", "payslips"]);
export const useExcuseLate = () => useWrite(api.excuseLate, ({ on }) => (on ? "Excused" : "Counts again"), ["checkIns"]);
export const useLateTalk = () => useWrite(api.lateTalk, "Saved. The warning is on their phone", ["checkIns"]);
export const useLateDutyDone = () => useWrite(api.lateDutyDone, "Done", ["checkIns"]);
export const useSetLateness = () => useWrite(api.setLateness, (on) => (on ? "Lateness counts from today" : "Lateness is off"), ["checkIns"]);
export const useReadWarning = () => useWrite(api.readWarning, "Thank you", ["checkIns"]);
