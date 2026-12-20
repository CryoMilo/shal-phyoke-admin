import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/pillow";
import { showToast } from "../utils/toastUtils";

export const pillowKeys = { settings: ["pillow", "settings"], day: (day) => ["pillow", "day", day] };

export const usePillow = () => useQuery({ queryKey: pillowKeys.settings, queryFn: api.getPillow });
export const usePillowDay = (day) => useQuery({ queryKey: pillowKeys.day(day), queryFn: () => api.getPillowDay(day), staleTime: 60_000 });

// quiet: no "Saved" toast (marking the New tag seen).
export const useSavePillow = ({ quiet = false } = {}) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: api.savePillow,
		onSuccess: (value) => {
			client.setQueryData(pillowKeys.settings, value);
			if (!quiet) showToast.success("Saved");
		},
	});
};
