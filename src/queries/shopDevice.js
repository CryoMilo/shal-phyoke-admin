import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/shopDevice";

const key = ["shopDevice"];

export const useShopDevice = ({ every = 5000 } = {}) => useQuery({ queryKey: key, queryFn: () => api.getShopDevice(), refetchInterval: every });

export const useDeviceVolume = () => useMutation({ mutationFn: api.setDeviceVolume });

export const useCancelSavedUpdate = () => {
	const client = useQueryClient();
	return useMutation({ mutationFn: api.cancelSavedUpdate, onSettled: () => client.invalidateQueries({ queryKey: key }) });
};

// send(command, done(view), limit): presses a button on the shop laptop and waits for its answer: { ok, note }.
export const useDeviceCommand = () => {
	const client = useQueryClient();
	return async (command, done = (v) => v.command?.status === "done", limit = 20_000) => {
		try {
			const id = await api.sendDeviceCommand(command);
			const until = Date.now() + limit;
			while (Date.now() < until) {
				await new Promise((r) => setTimeout(r, 1000));
				const view = await api.getShopDevice(id).catch(() => null); // one lost check is no failure
				if (!view) continue;
				client.setQueryData(key, view);
				const failed = view.command?.status === "failed";
				if (failed || done(view)) return { ok: !failed, note: view.command?.note };
			}
		} catch (e) {
			console.error("Shop device:", e);
		}
		return { ok: false };
	};
};
