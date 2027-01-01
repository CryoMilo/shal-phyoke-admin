import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/settings";
import { showToast } from "../utils/toastUtils";

export { DEFAULT_PERMISSIONS } from "../api/settings";

export const settingsKeys = {
	staffAccess: ["settings", "staffAccess"],
	dispatch: ["settings", "dispatch"],
	telegram: ["settings", "telegram"],
	scheduled: ["settings", "scheduled"],
	closedDays: ["settings", "closedDays"],
};

// Persisted, so the sidebar knows the settings at once on open.
export const useStaffAccess = () => useQuery({ queryKey: settingsKeys.staffAccess, queryFn: api.getStaffAccess, staleTime: 300_000 });

// A settings row saved whole; the cache takes the new value at once.
const useSave = (key, mutationFn, message = "Saved") => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: (value) => {
			client.setQueryData(key, value);
			showToast.success(message);
		},
	});
};

export const useSaveStaffAccess = () => useSave(settingsKeys.staffAccess, api.saveStaffAccess);

export const useDispatchTexts = () => useQuery({ queryKey: settingsKeys.dispatch, queryFn: api.getDispatchTexts, staleTime: 300_000 });
export const useSaveDispatchTexts = () => useSave(settingsKeys.dispatch, api.saveDispatchTexts);

export const useTelegramSettings = () => useQuery({ queryKey: settingsKeys.telegram, queryFn: api.getTelegramSettings });
export const useSaveTelegramSettings = () => useSave(settingsKeys.telegram, api.saveTelegramSettings);

export const useSendTelegramTest = () =>
	useMutation({ mutationFn: api.sendTelegramTest, onSuccess: () => showToast.success("Test sent to Admins") });

export const useScheduled = () => useQuery({ queryKey: settingsKeys.scheduled, queryFn: api.listScheduled });
const useScheduledChange = (mutationFn, message) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: () => {
			client.invalidateQueries({ queryKey: settingsKeys.scheduled });
			showToast.success(message);
		},
	});
};
export const useSaveScheduled = () => useScheduledChange(api.saveScheduled, "Scheduled");
export const useCancelScheduled = () => useScheduledChange(api.cancelScheduled, "Message cancelled");

export const useClosedDays = () => useQuery({ queryKey: settingsKeys.closedDays, queryFn: api.listClosedDays });
// Procurement's next counts and orders move with them.
const useClosedChange = (mutationFn, message) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: async () => {
			client.invalidateQueries({ queryKey: ["buying"] });
			await client.invalidateQueries({ queryKey: settingsKeys.closedDays });
			showToast.success(message);
		},
	});
};
export const useAddClosedDays = () => useClosedChange(api.addClosedDays, "Closed");
export const useRemoveClosedDays = () => useClosedChange(api.removeClosedDays, "Open again");
