import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Phone, MapPin, Building2 } from "lucide-react";
import useOrderStore from "../../../stores/orderStore";
import { useCustomerSearch } from "../../../queries/customers";
import { showToast } from "../../../utils/toastUtils";
import { Field } from "../../ui/Field";
import { fieldBox } from "../../ui/fieldStyles";

const NO_CUSTOMERS = [];

// Delivery customer: typing the name searches saved customers (same logic as before), then Phone, Building, Address.
const DeliverTo = () => {
	const customerInfo = useOrderStore((s) => s.customerInfo);
	const setCustomerInfo = useOrderStore((s) => s.setCustomerInfo);
	const [showSuggestions, setShowSuggestions] = useState(false);
	const boxRef = useRef(null);
	const justSelected = useRef(false);
	const [term, setTerm] = useState("");

	useEffect(() => {
		const onDown = (e) => boxRef.current && !boxRef.current.contains(e.target) && setShowSuggestions(false);
		document.addEventListener("mousedown", onDown);
		return () => document.removeEventListener("mousedown", onDown);
	}, []);

	useEffect(() => {
		if (justSelected.current) {
			justSelected.current = false;
			return;
		}
		setTerm(customerInfo?.name?.trim() ?? "");
	}, [customerInfo?.name]);

	const search = useCustomerSearch(term);
	const suggestions = (term && search.data) || NO_CUSTOMERS;
	useEffect(() => setShowSuggestions(suggestions.length > 0), [suggestions]);

	const pick = (c) => {
		justSelected.current = true;
		setShowSuggestions(false);
		setTerm("");
		setCustomerInfo((prev) => ({
			...prev,
			name: c.name || "",
			phone: c.phone || "",
			address: c.delivery_address || "",
			buildingInfo: c.building_info || "",
			customerId: c.id,
		}));
		showToast.info("Customer details auto-filled");
	};
	const set = (key) => (e) => setCustomerInfo((prev) => ({ ...prev, [key]: e.target.value }));

	return (
		<div>
			<p className="mb-2 text-xs font-semibold text-muted">Deliver to</p>
			<div className="relative" ref={boxRef}>
				<Field
					label="Name (required)"
					autoComplete="off"
					value={customerInfo?.name || ""}
					hint={search.isFetching ? "Searching saved customers…" : customerInfo?.customerId ? "Linked to a saved customer" : undefined}
					onChange={(e) => {
						justSelected.current = false;
						setCustomerInfo((prev) => ({ ...prev, name: e.target.value, customerId: null }));
						setShowSuggestions(true);
					}}
					onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
				/>
				{customerInfo?.customerId && (
					<CheckCircle2 className="absolute right-3 top-9 size-4 text-success" aria-label="Linked" />
				)}
				{showSuggestions && suggestions.length > 0 && (
					<ul className="absolute inset-x-0 top-[76px] z-20 max-h-60 overflow-y-auto rounded-box bg-base-100 p-1 shadow-overlay">
						{suggestions.map((c) => (
							<li key={c.id}>
								<button
									type="button"
									onClick={() => pick(c)}
									className="press flex w-full flex-col gap-0.5 rounded-field p-2.5 text-left hover:bg-base-200">
									<span className="flex items-center justify-between gap-2 text-sm font-semibold">
										{c.name}
										{c.total_orders > 0 && (
											<span className="text-xs font-normal text-muted">
												{c.total_orders} {c.total_orders === 1 ? "order" : "orders"}
											</span>
										)}
									</span>
									<span className="flex flex-wrap gap-x-3 text-xs text-muted">
										{c.phone && (
											<span className="flex items-center gap-1">
												<Phone className="size-3" aria-hidden />
												{c.phone}
											</span>
										)}
										{c.building_info && (
											<span className="flex items-center gap-1">
												<Building2 className="size-3" aria-hidden />
												{c.building_info}
											</span>
										)}
										{c.delivery_address && (
											<span className="flex items-center gap-1">
												<MapPin className="size-3" aria-hidden />
												{c.delivery_address}
											</span>
										)}
									</span>
									{c.default_notes && <span className="text-xs italic text-accent">{c.default_notes}</span>}
								</button>
							</li>
						))}
					</ul>
				)}
			</div>
			<Field label="Phone" type="tel" value={customerInfo?.phone || ""} onChange={set("phone")} />
			<Field
				label="Building (room, floor, landmark)"
				value={customerInfo?.buildingInfo || ""}
				onChange={set("buildingInfo")}
			/>
			<Field label="Address" id="deliver-address">
				<textarea
					id="deliver-address"
					rows={2}
					className={`${fieldBox()} !h-auto min-h-16 py-2.5 outline-none`}
					value={customerInfo?.address || ""}
					onChange={set("address")}
				/>
			</Field>
		</div>
	);
};

export default DeliverTo;
