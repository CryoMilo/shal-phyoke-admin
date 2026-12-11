import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/suggestions";

const HOUR = 60 * 60 * 1000;
export const suggestionKeys = {
	all: ["suggestions"],
	notes: (customerId) => ["suggestions", "notes", customerId ?? null],
	hidden: (kinds) => ["suggestions", "hidden", kinds],
};

// One call when POS opens (and one per linked customer), kept an hour; filtering happens on the device.
export const useNoteSuggestions = (customerId = null) =>
	useQuery({ queryKey: suggestionKeys.notes(customerId), queryFn: () => api.noteSuggestions(customerId), staleTime: HOUR, gcTime: HOUR });

export const useHiddenSuggestions = (kinds) =>
	useQuery({ queryKey: suggestionKeys.hidden(kinds), queryFn: () => api.listHiddenSuggestions(kinds) });

export const useSetSuggestionHidden = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: ({ kind, text, hidden }) => (hidden ? api.hideSuggestion(kind, text) : api.showSuggestion(kind, text)),
		onSuccess: () => client.invalidateQueries({ queryKey: suggestionKeys.all }),
	});
};
