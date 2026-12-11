import { useEffect, useRef, useState } from "react";
import { Copy, Check } from "lucide-react";
import { getCustomer, updateBuildingInfo } from "../../api/customers";
import { showToast } from "../../utils/toastUtils";
import { copyText } from "../../utils/clipboard";
import { riderMessage, PICKUP_DIRECTIONS } from "../../utils/riderMessage";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Segmented } from "../ui/Segmented";
import { fieldBox } from "../ui/fieldStyles";

const MODES = [
	{ value: "drop", label: "Drop off" },
	{ value: "call", label: "Call on arrival" },
];

// The Thai instruction for the rider (pasted into the delivery app's chat).
const dispatchInstruction = (mode, phone, building) => {
	const bldg = building?.trim() ? `ตึก ${building.trim()}` : "";
	const tel = phone?.trim() || "";
	if (mode === "call") return `ถึงแล้วโทรหา ${tel || "ลูกค้า"}${bldg ? ` ${bldg}` : ""}`;
	const base = bldg ? `วางไว้ที่จุดรับส่งอาหาร ${bldg}` : "วางไว้ที่จุดรับส่งอาหาร";
	return tel
		? `${base} • หากเป็นไปได้ รบกวนส่งหมายเลขตะกร้าเข้ามาในแชท`
		: `${base} • ไม่ต้องติดต่อลูกค้า • หากเป็นไปได้ รบกวนส่งหมายเลขตะกร้าเข้ามาในแชท`;
};

// Dispatch: phone and building make the rider instruction; the text stays editable and is copied, not printed.
const DispatchSheet = ({ isOpen, onClose, order }) => {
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
			getCustomer(order.customer_id)
				.then((c) => {
					if (!c?.building_info) return;
					setBuilding(c.building_info);
					setSavedBuilding(c.building_info);
					setText(dispatchInstruction("drop", p, c.building_info));
				})
				.catch((err) => console.error("Failed to fetch customer building_info:", err));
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
			// Pickup directions (how to find the shop) go first, then the delivery instruction.
			await copyText(riderMessage(text));
			setCopied(true);
			showToast.success("Rider message copied");
			setTimeout(() => setCopied(false), 2000);
		} catch (err) {
			console.error("Failed to copy instruction:", err);
			showToast.error("Couldn't copy the instruction");
			return;
		}
		// Remember a new building for this customer, as the old pager did.
		const b = building.trim();
		if (order?.customer_id && b && b !== savedBuilding.trim()) {
			updateBuildingInfo(order.customer_id, b)
				.then(() => setSavedBuilding(b))
				.catch((err) => console.error("Failed to save building_info:", err));
		}
	};

	return (
		<Sheet
			open={isOpen}
			onOpenChange={(o) => !o && onClose()}
			title="Dispatch"
			description={order?.customer_name || undefined}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Close
					</Button>
					<Button onClick={copy} disabled={!text.trim()} className="gap-1.5">
						{copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
						Copy
					</Button>
				</>
			}>
			<Field label="Phone" inputMode="tel" value={phone} onChange={(e) => update({ phone: e.target.value })} />
			<Field label="Building" value={building} onChange={(e) => update({ building: e.target.value })} />
			<Segmented
				className="mb-3"
				options={phone.trim() ? MODES : MODES.slice(0, 1)}
				value={mode}
				onChange={(m) => update({ mode: m })}
			/>
			<div className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">Pickup (copied first)</div>
				<p className="rounded-field bg-base-200 px-3 py-2.5 text-sm leading-relaxed text-muted">{PICKUP_DIRECTIONS}</p>
			</div>
			<Field label="Instruction" id="dispatch-instruction" className="mb-0">
				<textarea
					ref={boxRef}
					id="dispatch-instruction"
					rows={3}
					className={`${fieldBox()} !h-auto resize-none overflow-hidden py-2.5 leading-relaxed outline-none`}
					value={text}
					onChange={(e) => setText(e.target.value)}
				/>
			</Field>
		</Sheet>
	);
};

export default DispatchSheet;
