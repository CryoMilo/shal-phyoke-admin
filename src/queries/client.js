import { QueryClient, MutationCache } from "@tanstack/react-query";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { showToast } from "../utils/toastUtils";

// Only these survive a reload, so the POS shows its menu and the sidebar its pages at once.
export const PERSISTED_KEYS = ["menu", "quickNotes", "settings"];
const PERSIST_KEY = "sp-query-cache";

export const queryClient = new QueryClient({
	defaultOptions: {
		queries: { staleTime: 60_000, retry: 2 },
		mutations: { retry: 0 },
	},
	// One error toast per failed save; a failed load shows its own state, never a toast.
	mutationCache: new MutationCache({
		onError: (error, _vars, _ctx, mutation) => {
			if (mutation.meta?.silentError) return;
			showToast.error(error?.message || "Something went wrong");
		},
	}),
});

const persister = createSyncStoragePersister({ storage: globalThis.localStorage, key: PERSIST_KEY });

export const persistOptions = {
	persister,
	buster: import.meta.env.VITE_BUILD_ID,
	maxAge: 7 * 24 * 3600 * 1000,
	dehydrateOptions: {
		shouldDehydrateQuery: (q) => q.state.status === "success" && PERSISTED_KEYS.includes(q.queryKey[0]),
	},
};

export const clearQueryCache = async () => {
	queryClient.clear();
	globalThis.localStorage?.removeItem(PERSIST_KEY);
};
