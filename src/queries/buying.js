import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/buying";
import { useT } from "../i18n/language";
import { showToast } from "../utils/toastUtils";

const KEY = ["buying"];
const EMERGENCY = [...KEY, "emergency"];
const ITEMS = [...KEY, "items"];

export const useMine = ({ enabled = true } = {}) => useQuery({ queryKey: [...KEY, "mine"], queryFn: api.getMine, enabled });
export const useEmergency = () => useQuery({ queryKey: EMERGENCY, queryFn: api.getEmergency });
export const useBoard = () => useQuery({ queryKey: [...KEY, "board"], queryFn: api.getBoard });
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
export const usePayRound = () =>
	useWrite(api.payRound, "Saved", (client) => ({
		onSettled: () => Promise.all([client.invalidateQueries({ queryKey: KEY }), client.invalidateQueries({ queryKey: ["overheads2"] })]),
	}));
export const useSaveItem = () => useWrite(api.saveItem, "Saved");
export const useSaveVendor = () => useWrite(api.saveVendor, "Saved");
export const useSetCheckers = () => useWrite(api.setCheckers, "Saved");
export const useDeleteVendor = () => useWrite(api.deleteVendor, "Vendor deleted");
export const useAssignItems = () =>
	useWrite(api.assignItems, null, (client) => ({
		onMutate: async (map) => {
			await client.cancelQueries({ queryKey: ITEMS });
			const before = client.getQueryData(ITEMS);
			client.setQueryData(ITEMS, (list = []) => list.map((i) => (map[i.id] ? { ...i, employee_id: map[i.id] } : i)));
			return { before };
		},
		onError: (_e, _map, ctx) => client.setQueryData(ITEMS, ctx?.before),
	}));
