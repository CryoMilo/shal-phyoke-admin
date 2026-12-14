import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/settings";
import { showToast } from "../utils/toastUtils";

export { DEFAULT_PERMISSIONS } from "../api/settings";

export const settingsKeys = { staffAccess: ["settings", "staffAccess"] };

// Persisted, so the sidebar and auto-print know the settings at once on open.
export const useStaffAccess = () => useQuery({ queryKey: settingsKeys.staffAccess, queryFn: api.getStaffAccess, staleTime: 300_000 });

export const useSaveStaffAccess = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: api.saveStaffAccess,
		onSuccess: (value) => {
			client.setQueryData(settingsKeys.staffAccess, value);
			showToast.success("Settings updated successfully");
		},
	});
};
