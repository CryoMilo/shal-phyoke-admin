// src/components/orders/DeliveryPagerModal.jsx
// Dispatch, matching the overhaul's Dispatch sheet: phone and building make the rider instruction;
// Copy sends the pickup directions, then the instruction. Nothing is printed.
import React, { useEffect, useRef, useState } from "react";
import { X, Copy, Check } from "lucide-react";
import { supabase } from "../../services/supabase";
import { showToast } from "../../utils/toastUtils";
import { riderMessage, dispatchInstruction, PICKUP_DIRECTIONS } from "../../utils/riderMessage";

const MODES = [
	{ value: "drop", label: "Drop off" },
	{ value: "call", label: "Call on arrival" },
];

const copyText = async (text) => {
	if (navigator?.clipboard?.writeText) return navigator.clipboard.writeText(text);
	const area = document.createElement("textarea");
	area.value = text;
	document.body.appendChild(area);
	area.select();
	document.execCommand("copy");
	document.body.removeChild(area);
};

const DeliveryPagerModal = ({ isOpen, onClose, order }) => {
	const [phone, setPhone] = useState("");
	const [building, setBuilding] = useState("");
	const [savedBuilding, setSavedBuilding] = useState("");
	const [mode, setMode] = useState("drop");
	const [text, setText] = useState("");
	const [copied, setCopied] = useState(false);
	const boxRef = useRef(null);

	const update = (next) => {
		const p = next.phone ?? phone;
		const b = next.building ?? building;
		const m = next.mode ?? (p.trim() ? mode : "drop"); // calling needs a phone number
		setPhone(p);
		setBuilding(b);
		setMode(m);
		setText(dispatchInstruction(m, p, b));
	};

	useEffect(() => {
		if (!isOpen || !order) return;
		const b = order.building_info || order.customers?.building_info || "";
		const p = order.customer_phone || "";
		setPhone(p);
		setBuilding(b);
		setSavedBuilding(b);
		setMode("drop");
		setText(dispatchInstruction("drop", p, b));
		setCopied(false);
		if (!b && order.customer_id)
			supabase
				.from("customers")
				.select("building_info")
				.eq("id", order.customer_id)
				.single()
				.then(({ data }) => {
					if (!data?.building_info) return;
					setBuilding(data.building_info);
					setSavedBuilding(data.building_info);
					setText(dispatchInstruction("drop", p, data.building_info));
				}, (err) => console.error("Failed to fetch customer building_info:", err));
	}, [isOpen, order]);

	// Show the whole instruction: the box grows with its text.
	useEffect(() => {
		const el = boxRef.current;
		if (!el) return;
		el.style.height = "auto";
		el.style.height = `${el.scrollHeight}px`;
	}, [text, isOpen]);

	const copy = async () => {
		try {
			await copyText(riderMessage(text));
			setCopied(true);
			showToast.success("Rider message copied");
			setTimeout(() => setCopied(false), 2000);
		} catch (err) {
			console.error("Failed to copy instruction:", err);
			showToast.error("Couldn't copy the instruction");
			return;
		}
		// Remember a new building for this customer, as the pager did.
		const b = building.trim();
		if (order?.customer_id && b && b !== savedBuilding.trim()) {
			const { error } = await supabase
				.from("customers")
				.update({ building_info: b, updated_at: new Date().toISOString() })
				.eq("id", order.customer_id);
			if (error) console.error("Failed to save building_info:", error);
			else setSavedBuilding(b);
		}
	};

	if (!isOpen || !order) return null;
	const modes = phone.trim() ? MODES : MODES.slice(0, 1);

	return (
		<div className="modal modal-open z-[9999]">
			<div className="modal-box max-w-md p-0 rounded-2xl">
				<div className="flex items-start justify-between gap-2 border-b border-base-300 p-4">
					<div className="min-w-0">
						<h3 className="text-lg font-bold">Dispatch</h3>
						{order.customer_name && <p className="truncate text-sm opacity-60">{order.customer_name}</p>}
					</div>
					<button type="button" aria-label="Close" className="btn btn-sm btn-circle btn-ghost" onClick={onClose}>
						<X className="w-4 h-4" />
					</button>
				</div>

				<div className="space-y-3 p-4">
					<label className="block">
						<span className="mb-1 block text-[13px] font-medium">Phone</span>
						<input
							inputMode="tel"
							className="input input-bordered w-full"
							value={phone}
							onChange={(e) => update({ phone: e.target.value })}
						/>
					</label>
					<label className="block">
						<span className="mb-1 block text-[13px] font-medium">Building</span>
						<input className="input input-bordered w-full" value={building} onChange={(e) => update({ building: e.target.value })} />
					</label>

					<div role="radiogroup" className="flex rounded-lg bg-base-200 p-1">
						{modes.map((m) => (
							<button
								key={m.value}
								type="button"
								role="radio"
								aria-checked={mode === m.value}
								onClick={() => update({ mode: m.value })}
								className={`h-10 flex-1 rounded-md text-sm font-medium ${
									mode === m.value ? "bg-primary font-semibold text-primary-content shadow" : "opacity-80"
								}`}>
								{m.label}
							</button>
						))}
					</div>

					<div>
						<span className="mb-1 block text-[13px] font-medium">Pickup (copied first)</span>
						<p className="rounded-lg bg-base-200 px-3 py-2.5 text-sm leading-relaxed opacity-70">{PICKUP_DIRECTIONS}</p>
					</div>
					<label className="block">
						<span className="mb-1 block text-[13px] font-medium">Instruction</span>
						<textarea
							ref={boxRef}
							rows={3}
							className="textarea textarea-bordered w-full resize-none overflow-hidden text-sm leading-relaxed"
							value={text}
							onChange={(e) => setText(e.target.value)}
						/>
					</label>
				</div>

				<div className="flex justify-end gap-2 border-t border-base-300 p-4">
					<button type="button" className="btn btn-ghost" onClick={onClose}>
						Close
					</button>
					<button type="button" className="btn btn-primary gap-1.5" disabled={!text.trim()} onClick={copy}>
						{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
						Copy
					</button>
				</div>
			</div>
			<div className="modal-backdrop" onClick={onClose} />
		</div>
	);
};

export default DeliveryPagerModal;
