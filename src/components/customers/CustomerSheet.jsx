import { useState } from "react";
import { ChevronRight, Merge, Ticket } from "lucide-react";
import { useCustomerCoupons, useCustomerOrders, useLinkMessenger, useMergeCustomers, useUpdateCustomer } from "../../queries/customers";
import { useAuth } from "../../contexts/AuthContext";
import { showToast } from "../../utils/toastUtils";
import { formatBaht } from "../../utils/money";
import { Sheet } from "../ui/Sheet";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";
import { lastOrderLabel } from "./customerFilters";
import { NameTag } from "./CustomerLine";
import CustomerPicker from "./CustomerPicker";
import GiveCoupon from "./GiveCoupon";
import MergeStep from "./MergeStep";
import { couponText } from "../../utils/couponUtils";

const dayMonth = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const label = "mb-1 mt-4 text-[12.5px] font-semibold text-base-content/65";
const FIELDS = ["name", "phone", "building_info", "delivery_address", "default_notes"];
const toForm = (c) => Object.fromEntries(FIELDS.map((k) => [k, c?.[k] ?? ""]));

// Computers: the same content beside the list instead of over it.
export const SidePanel = ({ title, description, footer, children }) => (
	<section aria-label="Customer details" className="sticky top-4 flex h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-box bg-base-100 pt-[18px] shadow-card">
		{title && (
			<div className="px-5 pb-3 text-center">
				<h2 className="text-[17px] font-semibold">{title}</h2>
				{description && <p className="mt-0.5 text-[13px] text-base-content/65">{description}</p>}
			</div>
		)}
		<div className="min-h-0 flex-1 overflow-y-auto px-[18px]">{children}</div>
		{footer && <div className="flex gap-2 px-[18px] py-4 [&>*]:flex-1">{footer}</div>}
	</section>
);

const Stat = ({ value, name }) => (
	<div>
		<b className="block text-[17px] leading-tight tabular-nums">{value}</b>
		<span className="text-xs text-base-content/65">{name}</span>
	</div>
);

const Action = ({ icon, title, sub, className, onClick }) => {
	const Icon = icon;
	return (
		<button type="button" onClick={onClick} className={`press flex w-full items-center gap-[11px] rounded-box border border-base-300 px-3 py-[11px] text-left text-sm font-semibold ${className}`}>
			<Icon className={`size-4 flex-none ${icon === Merge ? "rotate-180" : ""}`} aria-hidden />
			<span className="flex-1">
				{title}
				{sub && <small className="block text-[12.5px] font-normal text-base-content/65">{sub}</small>}
			</span>
			<ChevronRight className="size-4 flex-none" aria-hidden />
		</button>
	);
};

const Edit = ({ customer, frame, onBack, onChange }) => {
	const Frame = frame;
	const [form, setForm] = useState(() => toForm(customer));
	const update = useUpdateCustomer();
	const link = useLinkMessenger();
	const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
	const nameMissing = !form.name.trim();

	const save = async () => {
		if (nameMissing) return;
		const data = { ...form, name: form.name.trim() };
		let saved;
		try {
			saved = await update.mutateAsync({ id: customer.id, data });
		} catch {
			return; // the shared handler has shown the error; keep the form
		}
		showToast.success("Customer saved");
		onChange({ ...customer, ...data, ...saved });
		onBack();
	};
	const unlink = async () => {
		try {
			await link.mutateAsync({ customerId: customer.id, psid: null });
		} catch {
			return; // the shared handler has shown the error
		}
		onChange({ ...customer, messenger_psid: null, messenger_name: null });
	};

	return (
		<Frame
			open
			onOpenChange={(o) => !o && onBack()}
			title={`Edit ${customer.name}`}
			footer={
				<>
					<Button variant="danger" onClick={onBack}>
						Cancel
					</Button>
					<Button className="!flex-[1.6]" onClick={save} loading={update.isPending} disabled={nameMissing}>
						Save
					</Button>
				</>
			}>
			<Field label="Name (required)" value={form.name} onChange={set("name")} error={nameMissing ? "Enter a name" : undefined} />
			<Field label="Phone" inputMode="tel" value={form.phone} onChange={set("phone")} />
			<Field label="Building" value={form.building_info} onChange={set("building_info")} />
			<Field label="Address" value={form.delivery_address} onChange={set("delivery_address")} />
			<Field label="Usual notes" value={form.default_notes} onChange={set("default_notes")} />
			{customer.messenger_psid && (
				<div className="mt-4 flex items-center justify-between gap-3">
					<span className="min-w-0 text-sm">
						Messenger: {customer.messenger_name || "linked"}
						<small className="block text-[12.5px] text-base-content/65">Unlink only if it is the wrong person. Past orders stay here.</small>
					</span>
					<Button variant="secondary" size="sm" onClick={unlink} loading={link.isPending}>
						Unlink
					</Button>
				</div>
			)}
		</Frame>
	);
};

const View = ({ customer: c, frame, onClose, onNewDelivery, onStep }) => {
	const Frame = frame;
	const { isAdmin } = useAuth();
	const { data: orders = [], isPending } = useCustomerOrders(c.id);
	const { data: coupons } = useCustomerCoupons(c.id, isAdmin);
	const stamps = Math.max(0, coupons?.stamp?.coupons ?? 0);
	const waiting = (coupons?.given?.length ?? 0) + stamps;
	const dishes = (o) =>
		(o.order_lines || [])
			.filter((l) => l.kind === "item")
			.map((l) => `${l.quantity}x ${l.name_burmese || l.name_english}`)
			.join(", ");
	const facts = [
		["Phone", c.phone],
		["Address", c.delivery_address],
		["Building", c.building_info],
		["Usual notes", c.default_notes],
		["Last fee", c.last_delivery_fee > 0 && formatBaht(c.last_delivery_fee)],
		[c.other_names?.includes(" · ") ? "Old names" : "Old name", c.other_names],
	].filter(([, v]) => v);

	return (
		<Frame
			open
			onOpenChange={(o) => !o && onClose()}
			title={<NameTag c={c} className="justify-center" />}
			description={`Last order ${lastOrderLabel(c.last_order_at)}`}
			footer={
				<>
					<Button variant="secondary" onClick={() => onStep("edit")}>
						Edit
					</Button>
					{/* Only admins take deliveries (New Order's rule), so staff get Edit alone. */}
					{onNewDelivery && (
						<Button className="!flex-[1.6]" onClick={() => onNewDelivery(c)}>
							New delivery
						</Button>
					)}
				</>
			}>
			<div className="grid auto-cols-fr grid-flow-col rounded-[10px] bg-base-200 px-1 py-2.5 text-center">
				<Stat value={c.total_orders ?? 0} name={c.total_orders === 1 ? "order" : "orders"} />
				<Stat value={formatBaht(c.total_spent ?? 0)} name="spent" />
				{isAdmin && <Stat value={coupons ? waiting : "–"} name={waiting === 1 ? "coupon" : "coupons"} />}
			</div>
			<dl className="mt-3.5 space-y-[9px] text-sm">
				{facts.map(([k, v]) => (
					<div key={k} className="grid grid-cols-[84px_minmax(0,1fr)] gap-2.5">
						<dt className="text-base-content/65">{k}</dt>
						<dd className="break-words">{v}</dd>
					</div>
				))}
			</dl>
			{isAdmin && (
				<>
					{/* Already merged: a third name is merged from its own page. */}
					{!c.other_names && <Action icon={Merge} title="Merge with another customer" sub="Same person saved under two names" className="mt-4" onClick={() => onStep("pick")} />}
					<Action icon={Ticket} title="Give coupon" className={c.other_names ? "mt-4" : "mt-2"} onClick={() => onStep("coupon")} />
				</>
			)}

			<p className={label}>Last orders</p>
			{isPending ? (
				<div className="skeleton h-12 rounded-field" />
			) : orders.length === 0 ? (
				<p className="text-sm text-base-content/65">No orders yet</p>
			) : (
				<ul className="divide-y divide-base-200 text-[13.5px]">
					{orders.map((o) => (
						<li key={o.id} className="flex justify-between gap-2.5 py-2" title={o.order_number}>
							<span className="truncate">
								{lastOrderLabel(o.created_at)}
								{o.pos_order_status === "cancelled" && " · Cancelled"} · {dishes(o)}
							</span>
							<span className="tabular-nums">{formatBaht(o.total_amount)}</span>
						</li>
					))}
				</ul>
			)}

			{waiting > 0 && (
				<>
					<p className={label}>Coupons</p>
					<ul className="divide-y divide-base-200 text-sm">
						{(coupons.given ?? []).map((g) => (
							<li key={g.id} className="py-2">
								<span className="block font-semibold">{`${couponText(g)}${g.note ? ` · ${g.note}` : ""}`}</span>
								<span className="block text-xs text-base-content/65">{`From ${g.given_by}${g.expires_on ? ` · until ${dayMonth(g.expires_on)}` : ""}`}</span>
							</li>
						))}
						{Array.from({ length: stamps }, (_, i) => (
							<li key={`s${i}`} className="py-2 font-semibold">{`${couponText({ amount: coupons.stamp.value, percent: coupons.stamp.percent })} · stamp card`}</li>
						))}
					</ul>
				</>
			)}
			{c.favorite_items?.length > 0 && (
				<>
					<p className={label}>Favourite dishes</p>
					<p className="text-sm">{c.favorite_items.map((f) => `${f.name} ×${f.count}`).join(", ")}</p>
				</>
			)}
			{c.frequent_notes?.length > 0 && (
				<>
					<p className={label}>Common notes</p>
					<p className="text-sm text-note">{c.frequent_notes.map((n) => `${n.note} ×${n.count}`).join(", ")}</p>
				</>
			)}
		</Frame>
	);
};

const Body = ({ customer, mergeWith, onClose, onNewDelivery, onChange, side }) => {
	const Frame = side ? SidePanel : Sheet;
	const [step, setStep] = useState("view");
	const [other, setOther] = useState(mergeWith ?? null);
	const merge = useMergeCustomers();
	const back = () => setStep("view");

	const doMerge = async (keep) => {
		let merged;
		try {
			merged = await merge.mutateAsync({ a: customer.id, b: other.id, nameFrom: keep.id });
		} catch {
			return; // the shared handler has shown the error
		}
		showToast.success(`Merged into ${merged.name}`);
		setOther(null);
		back();
		onChange(merged);
	};

	if (other)
		return (
			<MergeStep
				x={customer}
				y={other}
				frame={Frame}
				busy={merge.isPending}
				// From the look-alikes there is no customer to go back to.
				onCancel={() => (mergeWith ? onClose() : setOther(null))}
				onMerge={doMerge}
			/>
		);
	const view = <View customer={customer} frame={Frame} onClose={onClose} onNewDelivery={onNewDelivery} onStep={setStep} />;
	if (step === "coupon")
		return (
			<>
				{side && view}
				<GiveCoupon customer={customer} onClose={back} />
			</>
		);
	if (step === "edit") return <Edit customer={customer} frame={Frame} onBack={back} onChange={onChange} />;
	if (step === "pick")
		return (
			<Frame
				open
				onOpenChange={(o) => !o && onClose()}
				title={`Who is ${customer.name}?`}
				description="Pick their other name"
				footer={
					<Button variant="secondary" onClick={back}>
						Back
					</Button>
				}>
				<CustomerPicker who={customer} onPick={setOther} />
			</Frame>
		);
	return view;
};

// A saved customer: their details and history, edit, merge, a coupon, or a new delivery. side: beside the list, not over it.
// mergeWith opens straight on merging the two. onChange gets the customer after an edit or a merge.
const CustomerSheet = ({ customer, mergeWith, ...rest }) =>
	customer ? <Body key={`${customer.id}:${mergeWith?.id ?? ""}`} customer={customer} mergeWith={mergeWith} {...rest} /> : null;

export default CustomerSheet;
