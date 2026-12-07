import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/accounts";
import { showToast } from "../utils/toastUtils";

export { isLocked } from "../api/accounts";

export const accountKeys = { all: ["accounts"] };

export const useAccounts = ({ enabled = true } = {}) =>
	useQuery({ queryKey: accountKeys.all, queryFn: api.listAccounts, staleTime: 300_000, enabled });

// Runs a staff-accounts action: { action, params, success? }. Resolves with the function's data.
export const useAccountAction = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: ({ action, params }) => api.accountAction(action, params),
		onSuccess: (_d, { success }) => {
			if (success) showToast.success(success);
			return client.invalidateQueries({ queryKey: accountKeys.all });
		},
	});
};

// For PinAccountModal and the account buttons: runs an action, resolves true on success (errors toast).
export const useRunAccount = () => {
	const action = useAccountAction();
	return async (name, params, success) => {
		try {
			await action.mutateAsync({ action: name, params, success });
			return true;
		} catch {
			return false;
		}
	};
};
