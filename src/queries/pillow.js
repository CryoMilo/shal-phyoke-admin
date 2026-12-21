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

export const useOrderPage = () => useQuery({ queryKey: ["pillow", "orderPage"], queryFn: api.getOrderPage });
export const useSaveOrderPage = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: api.saveOrderPage,
		onSuccess: (value) => {
			client.setQueryData(["pillow", "orderPage"], value);
			showToast.success("Saved");
		},
	});
};

export const usePillowKey = () => useQuery({ queryKey: ["pillow", "key"], queryFn: api.getKeyMeta });
export const useSetGeminiKey = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: api.setGeminiKey,
		onSuccess: () => {
			client.invalidateQueries({ queryKey: ["pillow", "key"] });
			showToast.success("Key saved");
		},
	});
};
export const useTestGeminiKey = () => useMutation({ mutationFn: api.testGeminiKey, meta: { silentError: true } });

export const useWays = () => useQuery({ queryKey: ["pillow", "ways"], queryFn: api.listWays });
const useWayChange = (mutationFn, message) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: () => {
			client.invalidateQueries({ queryKey: ["pillow", "ways"] });
			if (message) showToast.success(message);
		},
	});
};
export const useSaveWay = () => useWayChange(api.saveWay, "Saved");
export const useToggleWay = () => useWayChange(api.saveWay);
export const useRemoveWay = () => useWayChange(api.removeWay, "Removed");
export const useQrUrl = (path) => useQuery({ queryKey: ["pillow", "qr", path], queryFn: () => api.qrUrl(path), enabled: !!path, staleTime: 3_000_000 });
