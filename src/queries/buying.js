import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/buying";
import { useT } from "../i18n/language";
import { setUnits } from "../components/buying/units";
import { showToast } from "../utils/toastUtils";

const KEY = ["buying"];
const EMERGENCY = [...KEY, "emergency"];
const ITEMS = [...KEY, "items"];
const ASSIGN = [...KEY, "assign"];
const UNITS = [...KEY, "units"];

const readUnits = async () => {
	const rows = await api.listUnits();
	setUnits(rows);
	return rows;
};
export const useUnits = () => useQuery({ queryKey: UNITS, queryFn: readUnits });
// Reads something that shows units, with their names there first. Without them it still opens, and shows their ids.
const withUnits = (read) => async ({ client }) => {
	const [data] = await Promise.all([read(), client.fetchQuery({ queryKey: UNITS, queryFn: readUnits, staleTime: 600_000, retry: false }).catch(() => null)]);
	return data;
};

export const useMine = ({ enabled = true } = {}) => useQuery({ queryKey: [...KEY, "mine"], queryFn: withUnits(api.getMine), enabled });
export const useEmergency = () => useQuery({ queryKey: EMERGENCY, queryFn: withUnits(api.getEmergency) });
export const useBoard = () => useQuery({ queryKey: [...KEY, "board"], queryFn: withUnits(api.getBoard) });
export const useBuyItems = () => useQuery({ queryKey: ITEMS, queryFn: api.listItems });
export const useBuyVendors = () => useQuery({ queryKey: [...KEY, "vendors"], queryFn: api.listVendors });

// Every save re-reads all of it: one count can finish a round, clear a card and unlock an order.
const useWrite = (mutationFn, success, extra) => {
	const client = useQueryClient();
	const t = useT();
	return useMutation({
		mutationFn: async (vars) => {
			try {
				return await mutationFn(vars);
			} catch (error) {
				error.message = t.error(error.message);
				throw error;
			}
		},
		onSuccess: () => success && showToast.success(success === "Saved" ? t("saved") : success),
		onSettled: () => client.invalidateQueries({ queryKey: KEY }),
		...extra?.(client),
	});
};

export const useSaveCount = () => useWrite(api.saveCount, "Saved");
export const useSaveArrival = () => useWrite(api.saveArrival, "Saved");
export const useVolunteer = () => useWrite(api.volunteer);
export const useGiveBack = () => useWrite(api.giveBack);
export const useAddEmergency = () => useWrite(api.addEmergency);
export const usePassEmergency = () => useWrite(api.passEmergency);
// The number changes at once, and taps are saved one after another so the last one wins.
export const useEmergencyQty = () =>
	useWrite(api.setEmergencyQty, null, (client) => ({
		scope: { id: "emergency-qty" },
		onMutate: async ({ item, qty }) => {
			await client.cancelQueries({ queryKey: EMERGENCY });
			client.setQueryData(EMERGENCY, (d) => d && { ...d, items: d.items.map((i) => (i.item === item ? { ...i, qty } : i)) });
		},
	}));

export const useStartCount = () => useWrite(api.startCount);
export const useOrderRound = () => useWrite(api.orderRound, "Saved");
export const useIsHere = () => useWrite(api.isHere);
export const useCloseRound = () => useWrite(api.closeRound, "Closed");
export const useCancelCount = () => useWrite(api.closeRound, "Count cancelled");
export const usePayRound = () =>
	useWrite(api.payRound, "Saved", (client) => ({
		onSettled: () => Promise.all([client.invalidateQueries({ queryKey: KEY }), client.invalidateQueries({ queryKey: ["overheads2"] })]),
	}));
export const useSaveItem = () => useWrite(api.saveItem, "Saved");
// One price typed in the list: the row itself says it is saved.
export const useSavePrice = () => useWrite(api.saveItem);
export const useSaveUnit = () => useWrite(api.saveUnit, "Saved");
export const useSaveVendor = () => useWrite(api.saveVendor, "Saved");
export const useSetCheckers = () => useWrite(api.setCheckers, "Saved");
export const useDeleteVendor = () => useWrite(api.deleteVendor, "Vendor deleted");
// { item: person or null }. Drags save one after another, and show at once.
export const useAssignItems = () =>
	useWrite(api.assignItems, null, (client) => ({
		mutationKey: ASSIGN,
		scope: { id: "buying-assign" },
		onMutate: async (map) => {
			await client.cancelQueries({ queryKey: ITEMS });
			const before = Object.fromEntries((client.getQueryData(ITEMS) ?? []).map((i) => [i.id, i.employee_id]));
			client.setQueryData(ITEMS, (list = []) => list.map((i) => (i.id in map ? { ...i, employee_id: map[i.id] } : i)));
			return { before };
		},
		// Only its own items go back, and not one moved again since.
		onError: (_e, map, ctx) => client.setQueryData(ITEMS, (list) => list?.map((i) => (i.id in map && i.employee_id === map[i.id] ? { ...i, employee_id: ctx.before[i.id] } : i))),
		// Reading the list while another drag is still saving would undo that one on screen.
		onSettled: () => client.isMutating({ mutationKey: ASSIGN }) === 1 && client.invalidateQueries({ queryKey: KEY }),
	}));
