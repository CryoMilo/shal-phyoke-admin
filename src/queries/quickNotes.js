import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/quickNotes";
import { showToast } from "../utils/toastUtils";

export const quickNoteKeys = { all: ["quickNotes"] };

// Pickers show active notes A–Z.
export const activeNotes = (notes = []) =>
	notes.filter((n) => n.is_active).sort((a, b) => a.label.localeCompare(b.label));

// The notes an item offers, in the order the item lists them.
export const notesByIds = (notes = [], ids) => {
	if (!Array.isArray(ids)) return [];
	const byId = new Map(activeNotes(notes).map((n) => [n.id, n]));
	return ids.map((id) => byId.get(id)).filter(Boolean);
};

const EMPTY = [];

// Kept fresh by the shop:menu broadcast and persisted for instant start-up.
export const useQuickNotes = () => {
	const q = useQuery({ queryKey: quickNoteKeys.all, queryFn: api.listQuickNotes });
	return { ...q, notes: q.data ?? EMPTY };
};

const useNoteWrite = (mutationFn, success) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: (data, vars) => {
			showToast.success(success(data, vars));
			return client.invalidateQueries({ queryKey: quickNoteKeys.all });
		},
	});
};

export const useAddQuickNote = () => useNoteWrite(api.addQuickNote, (d) => `Quick Note added: ${d.label}`);
export const useUpdateQuickNote = () =>
	useNoteWrite(({ id, updates }) => api.updateQuickNote(id, updates), (d) => `Quick Note updated: ${d.label}`);
export const useDuplicateQuickNote = () => useNoteWrite(api.duplicateQuickNote, (d) => `Note duplicated: ${d.label}`);
export const useDeleteQuickNote = () =>
	useNoteWrite(({ id }) => api.deleteQuickNote(id), (_d, { label }) => `Quick Note "${label || "Note"}" removed from library`);
