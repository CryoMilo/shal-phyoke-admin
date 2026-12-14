import { useState } from "react";
import { Copy, Check } from "lucide-react";
import useOrderStore from "../../../stores/orderStore";
import { generateOrderDetailsText } from "../../../utils/orderUtils";
import { showToast } from "../../../utils/toastUtils";
import { copyText } from "../../../utils/clipboard";

// Copies the current order as text: in the order panel header, or pinned in the phone sheet's header.
const CopyOrderButton = () => {
	const s = useOrderStore();
	const subtotal = s.getSubtotal();
	const total = s.getTotalAmount();
	const [copied, setCopied] = useState(false);

	const copy = () => {
		if (s.cart.length === 0) return;
		const text = generateOrderDetailsText({
			cart: s.cart,
			customerInfo: s.customerInfo,
			orderType: s.orderType,
			tableNumber: s.tableNumber,
			subtotal,
			discountAmount: s.discountAmount,
			deliveryFee: s.deliveryFee,
			totalAmount: total,
			notes: s.notes,
		});
		copyText(text)
			.then(() => {
				setCopied(true);
				showToast.success("Order copied to clipboard!");
				setTimeout(() => setCopied(false), 2000);
			})
			.catch(() => showToast.error("Couldn't copy the order"));
	};

	return (
		<button
			type="button"
			onClick={copy}
			disabled={s.cart.length === 0}
			className="press flex h-9 items-center gap-1.5 rounded-field border border-base-300 px-3 text-sm disabled:opacity-40">
			{copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
			{copied ? "Copied" : "Copy"}
		</button>
	);
};

export default CopyOrderButton;
