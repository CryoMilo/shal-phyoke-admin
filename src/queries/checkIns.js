import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/checkIns";
import { showToast } from "../utils/toastUtils";

const MINUTE = 60_000;
const key = (...rest) => ["checkIns", ...rest];

// Staff: today's times. While something waits for an admin it looks again every 30 seconds.
export const useMyCheckIn = () =>
	useQuery({
		queryKey: key("mine"),
		queryFn: api.myCheckInToday,
		staleTime: 0,
		refetchInterval: (q) => (["in", "out"].some((k) => q.state.data?.[k]?.status === "waiting") ? 30_000 : false),
	});

// Coworkers who can be helped; read fresh each time the list opens.
export const useHelpCheckIn = (open) => useQuery({ queryKey: key("help"), queryFn: api.listHelpCheckIn, enabled: open, staleTime: 0, gcTime: 0 });

export const useCheckInPhotos = (paths) => {
	const list = [...new Set(paths.filter(Boolean))].sort();
	return useQuery({ queryKey: key("photos", list), queryFn: () => api.signCheckInPhotos(list), staleTime: 50 * MINUTE, enabled: list.length > 0, placeholderData: (old) => old }).data ?? {};
};

export const useCheckInDay = (date) => useQuery({ queryKey: key("day", date), queryFn: () => api.listCheckIns(date), refetchInterval: MINUTE });
export const useOffOn = (date) => useQuery({ queryKey: key("off", date), queryFn: () => api.listOffOn(date) });
export const useWaitingCheckIns = () => useQuery({ queryKey: key("waiting"), queryFn: api.listWaitingCheckIns, refetchInterval: MINUTE });
export const useMissingOut = () => useQuery({ queryKey: key("missing"), queryFn: api.listMissingOut });
export const useCheckInSetup = () => useQuery({ queryKey: key("setup"), queryFn: api.getCheckInSetup, staleTime: 0, refetchInterval: MINUTE });
export const useStaffPhones = () => useQuery({ queryKey: key("phones"), queryFn: api.listStaffPhones, staleTime: 0 });

const useWrite = (mutationFn, success) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: (_data, vars) => showToast.success(typeof success === "function" ? success(vars) : success),
		// Also after a refusal ("Already decided"): another admin may have changed the list.
		onSettled: () => client.invalidateQueries({ queryKey: key() }),
	});
};
export const useDecideCheckIn = () => useWrite(({ id, ok }) => api.decideCheckIn(id, ok), ({ ok }) => (ok ? "Approved" : "Declined"));
export const useAddCheckIn = () => useWrite(api.addCheckIn, "Time saved");
export const useEditCheckIns = () => useWrite(api.editCheckIns, (v) => (v.in ? "Times saved" : "Check-in removed"));
export const useSetShopSpot = () => useWrite(api.setShopSpot, "Shop location saved");
export const useNewCheckInCode = () => useWrite(api.newCheckInCode, "New QR made. Print it again");
export const useRemoveStaffPhone = () => useWrite(api.removeStaffPhone, "Phone removed");
