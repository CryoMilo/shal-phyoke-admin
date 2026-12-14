import useOrderStore from "../../stores/orderStore";
import { useNoteSuggestions } from "../../queries/suggestions";
import { pickSuggestions } from "../../utils/noteSuggest";

const NONE = [];

// The bar's three notes for the order note (no menuItemId) or one dish's note. A linked customer's
// own notes come first; the shop's fill the rest.
export const useSuggestedNotes = ({ value, menuItemId = null, exclude = NONE }) => {
	const customerId = useOrderStore((s) => s.customerInfo?.customerId) ?? null;
	const shop = useNoteSuggestions(null).data;
	const mine = useNoteSuggestions(customerId).data;
	const pick = (d) => (menuItemId ? d?.items?.[menuItemId] : d?.general) ?? NONE;
	return pickSuggestions({ customer: customerId ? pick(mine?.customer) : NONE, shop: pick(shop), value, exclude });
};
