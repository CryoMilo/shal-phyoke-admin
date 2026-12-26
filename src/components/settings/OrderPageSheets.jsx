import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Pause, Plus, Trash2 } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { fieldBox } from "../ui/fieldStyles";
import { Segmented } from "../ui/Segmented";
import { useOrderPage, useSaveOrderPage } from "../../queries/pillow";
import { DEFAULT_CLOCK, DEFAULT_FEES } from "./orderPageSettings";

// Settings › Pillow sheets for the order page (mockups S2, S5, S6, 2026-12-23) and the improvised fee buttons and clock times.
// Each saves the whole app_settings.order_page value with its own keys changed.

const numberIn = (v, max = 9999) => String(v ?? "").replace(/\D/g, "").slice(0, String(max).length);
const useSave = (onClose) => {
	const { data: page = {} } = useOrderPage();
	const save = useSaveOrderPage();
	return { page, save, put: (patch) => save.mutateAsync({ ...page, ...patch }).then(onClose, () => {}) };
};

const PAUSES = [
	{ key: "30", label: "30 minutes", minutes: 30 },
	{ key: "60", label: "1 hour", minutes: 60 },
	{ key: "off", label: "Until I turn it back on", minutes: null },
];

// S2: three choices, each saying when it ends. Pause starts it now.
export const PauseSheet = ({ open, onClose }) => {
	const { put, save } = useSave(onClose);
	const [pick, setPick] = useState("30");
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		if (open) setNow(new Date());
	}, [open]);
	const until = (m) => (m == null ? null : new Date(now.getTime() + m * 60_000));
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Pause app orders"
			description="The order page stops taking new orders. Requests already sent carry on, and you still approve them."
			footer={
				<Button
					className="w-full"
					loading={save.isPending}
					onClick={() => {
						const m = PAUSES.find((p) => p.key === pick).minutes;
						put({ pause: { until: m == null ? null : new Date(Date.now() + m * 60_000).toISOString() } });
					}}>
					<Pause className="size-4" aria-hidden />
					Pause
				</Button>
			}>
			<div role="radiogroup" aria-label="How long" className="overflow-hidden rounded-xl border border-base-300">
				{PAUSES.map((p) => (
					<button
						key={p.key}
						type="button"
						role="radio"
						aria-checked={pick === p.key}
						onClick={() => setPick(p.key)}
						className="press flex w-full items-center gap-3 border-b border-base-300 px-4 py-3 text-left last:border-b-0">
						<span className="flex-1 text-[15px]">
							{p.label}
							<small className="block text-[13px] text-muted">{p.minutes == null ? "No end time" : `Until ${format(until(p.minutes), "HH:mm")}`}</small>
						</span>
						<span className={`grid size-5 place-items-center rounded-full border-2 ${pick === p.key ? "border-primary bg-primary" : "border-base-300"}`}>
							{pick === p.key && <span className="size-2 rounded-full bg-primary-content" />}
						</span>
					</button>
				))}
			</div>
		</Sheet>
	);
};

const NumberRow = ({ title, sub, prefix, suffix, value, onChange }) => (
	<label className="flex items-center gap-3 border-b border-base-300 px-4 py-2.5 last:border-b-0">
		<span className="min-w-0 flex-1 text-[15px] font-semibold">
			{title}
			<small className="block text-[13px] font-normal text-muted">{sub}</small>
		</span>
		{prefix && <span className="text-muted">{prefix}</span>}
		<span className="w-20 flex-none">
			<input aria-label={title} inputMode="numeric" className={`${fieldBox(false)} text-right tabular-nums`} value={value} onChange={(e) => onChange(numberIn(e.target.value))} />
		</span>
		{suffix && <span className="text-muted">{suffix}</span>}
	</label>
);

// S5: the three numbers the stamp card uses, with the card as the order page draws it.
export const StampsSheet = ({ open, onClose }) => {
	const { page, save, put } = useSave(onClose);
	const [v, setV] = useState({ per: "", stamps: "", value: "", type: "fixed" });
	useEffect(() => {
		if (open) setV({ per: String(page.stamp_per ?? 100), stamps: String(page.coupon_stamps ?? 10), value: String(page.coupon_value ?? 69), type: page.coupon_percent ? "percent" : "fixed" });
	}, [open, page.stamp_per, page.coupon_stamps, page.coupon_value, page.coupon_percent]);
	const n = (k) => Number(v[k] || 0);
	const ok = n("per") > 0 && n("stamps") > 0 && n("stamps") <= 30 && n("value") > 0 && (v.type === "fixed" || n("value") <= 100);
	const shown = Math.min(n("stamps"), 30);
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Stamps & coupon"
			description="For orders from the order page. Food only; the delivery fee earns nothing."
			footer={
				<Button className="w-full" disabled={!ok} loading={save.isPending} onClick={() => put({ stamp_per: n("per"), coupon_stamps: n("stamps"), coupon_value: n("value"), coupon_percent: v.type === "percent" })}>
					Save
				</Button>
			}>
			<div className="overflow-hidden rounded-xl border border-base-300">
				<NumberRow title="One stamp for every" sub="Spent on food in one order" prefix="฿" value={v.per} onChange={(per) => setV({ ...v, per })} />
				<NumberRow title="Stamps for a coupon" sub="A full card" value={v.stamps} onChange={(stamps) => setV({ ...v, stamps })} />
				<div className="border-b border-base-300 px-4 py-3">
					<p className="mb-2 text-[15px] font-semibold">Coupon type</p>
					{/* A new type starts with an empty value, so ฿69 never turns into 69%. */}
					<Segmented
						options={[
							{ value: "fixed", label: "฿ off" },
							{ value: "percent", label: "% off" },
						]}
						value={v.type}
						onChange={(type) => type !== v.type && setV({ ...v, type, value: "" })}
					/>
				</div>
				<NumberRow title="Coupon value" sub="Taken off the food in one order" prefix={v.type === "fixed" && "฿"} suffix={v.type === "percent" && "%"} value={v.value} onChange={(value) => setV({ ...v, value })} />
			</div>
			<p className="mx-0.5 mt-3 text-[13px] text-muted">Unused stamp coupons change to the new value too.</p>
			<div className="mb-1.5 mt-4 text-xs font-semibold text-muted">On the order page</div>
			<div className="rounded-xl bg-base-200 p-3">
				<div className="flex flex-wrap gap-1.5" aria-hidden>
					{Array.from({ length: shown }, (_, i) => (
						<i key={i} className={`size-5 rounded-full border-2 ${i < Math.min(6, shown) ? "border-primary bg-primary" : "border-base-300 bg-base-100"}`} />
					))}
				</div>
				<p className="mt-2 text-sm">
					{Math.min(6, shown)} / {shown} stamps · ฿{n("per")} တိုင်း stamp 1 ခု
				</p>
			</div>
			<p className="mt-3 text-[12.5px] leading-snug text-muted">Changing these changes every card at once, past orders included. Coupons already used stay used.</p>
		</Sheet>
	);
};

// S6: the ticks a customer can tap on the special request. Burmese goes into the order notes; English is for English readers.
export const TicksSheet = ({ open, onClose }) => {
	const { page, save, put } = useSave(onClose);
	const [rows, setRows] = useState([]);
	useEffect(() => {
		if (open) setRows((page.ticks ?? []).map((t) => ({ ...t })));
	}, [open, page.ticks]);
	const set = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
	const clean = rows.filter((r) => r.my?.trim());
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Special-request ticks"
			description="Customers tap these on the order page. The Burmese words go into the order notes."
			footer={
				<Button className="w-full" loading={save.isPending} onClick={() => put({ ticks: clean.map((r) => ({ key: r.key, my: r.my.trim(), en: (r.en ?? "").trim() || null })) })}>
					Save ticks
				</Button>
			}>
			<ul className="flex flex-col gap-2">
				{rows.map((r, i) => (
					<li key={r.key} className="flex items-start gap-2 border-b border-base-200 pb-2 last:border-0">
						<div className="flex min-w-0 flex-1 flex-col gap-1.5">
							<input aria-label={`Tick ${i + 1}, Burmese`} className={fieldBox(false)} value={r.my ?? ""} placeholder="မြန်မာလို" onChange={(e) => set(i, { my: e.target.value })} />
							<input aria-label={`Tick ${i + 1}, English`} className={fieldBox(false)} value={r.en ?? ""} placeholder="English (optional)" onChange={(e) => set(i, { en: e.target.value })} />
						</div>
						<button type="button" aria-label={`Remove tick ${i + 1}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))} className="press grid size-11 place-items-center text-muted">
							<Trash2 className="size-4" aria-hidden />
						</button>
					</li>
				))}
			</ul>
			<button type="button" onClick={() => setRows((r) => [...r, { key: `tick-${Date.now()}`, my: "", en: "" }])} className="press mt-2 flex items-center gap-1.5 text-sm font-semibold">
				<Plus className="size-4" aria-hidden />
				Add a tick
			</button>
		</Sheet>
	);
};

// Improvised (Damian: "Improvise", 2026-12-23): the quick fee buttons on a delivery request, up to three.
export const FeeButtonsSheet = ({ open, onClose }) => {
	const { page, save, put } = useSave(onClose);
	const [fees, setFees] = useState(["", "", ""]);
	useEffect(() => {
		if (open) setFees([0, 1, 2].map((i) => String((page.fees ?? DEFAULT_FEES)[i] ?? "")));
	}, [open, page.fees]);
	const list = fees.filter(Boolean).map(Number);
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Fee buttons"
			description="The quick fees on a delivery request to a place not on the list. Any other fee can still be typed."
			footer={
				<Button className="w-full" disabled={!list.length} loading={save.isPending} onClick={() => put({ fees: list })}>
					Save
				</Button>
			}>
			<div className="flex gap-2">
				{fees.map((f, i) => (
					<label key={i} className="flex flex-1 items-center gap-1">
						<span className="text-muted">฿</span>
						<input aria-label={`Fee button ${i + 1}`} inputMode="numeric" placeholder="–" className={`${fieldBox(false)} text-center tabular-nums`} value={f} onChange={(e) => setFees(fees.map((x, j) => (j === i ? numberIn(e.target.value, 999) : x)))} />
					</label>
				))}
			</div>
		</Sheet>
	);
};

// Improvised: the request clock. Admins get a notice every `nudge` minutes; the customer is asked to wait or cancel at `ask`,
// and the request is cancelled 5 minutes later (the page offers "5 more minutes").
export const ClockSheet = ({ open, onClose }) => {
	const { page, save, put } = useSave(onClose);
	const [v, setV] = useState({ nudge: "", ask: "" });
	useEffect(() => {
		if (open) setV({ nudge: String(page.clock?.nudge ?? DEFAULT_CLOCK.nudge), ask: String(page.clock?.ask ?? DEFAULT_CLOCK.ask) });
	}, [open, page.clock]);
	const nudge = Number(v.nudge || 0);
	const ask = Number(v.ask || 0);
	const ok = nudge >= 1 && nudge <= 30 && ask >= 3 && ask <= 60;
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Request clock"
			description="How long a request to approve or a slip to check may wait."
			footer={
				<Button className="w-full" disabled={!ok} loading={save.isPending} onClick={() => put({ clock: { nudge, ask } })}>
					Save
				</Button>
			}>
			<div className="overflow-hidden rounded-xl border border-base-300">
				<NumberRow title="Remind admins every" sub="A notice in Telegram, in minutes" value={v.nudge} onChange={(x) => setV({ ...v, nudge: numberIn(x, 99) })} />
				<NumberRow title="Ask the customer after" sub="Wait 5 more minutes, or cancel" value={v.ask} onChange={(x) => setV({ ...v, ask: numberIn(x, 99) })} />
			</div>
			<p className="mt-3 text-[12.5px] leading-snug text-muted">{ok ? `Not handled by ${ask + 5} minutes, the request is cancelled and the customer is told.` : "Remind: 1–30 minutes. Ask: 3–60 minutes."}</p>
		</Sheet>
	);
};
