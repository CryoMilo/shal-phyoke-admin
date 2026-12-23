import { useState } from "react";
import { useCustomerCoupons, useCustomerOrders, useLinkMessenger, useUpdateCustomer } from "../../queries/customers";
import { useAuth } from "../../contexts/AuthContext";
import { showToast } from "../../utils/toastUtils";
import { formatBaht } from "../../utils/money";
import { Sheet } from "../ui/Sheet";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";
import { lastOrderLabel } from "./customerFilters";
import MessengerChats from "./MessengerChats";
import GiveCoupon from "./GiveCoupon";

const dayMonth = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const label = "mb-1.5 mt-4 text-xs font-semibold text-muted";
const FIELDS = ["name", "phone", "building_info", "delivery_address", "default_notes"];
const toForm = (c) => Object.fromEntries(FIELDS.map((k) => [k, c?.[k] ?? ""]));

const Body = ({ customer, onClose, onNewDelivery }) => {
	// Only admins take deliveries (New Order's rule), so staff get Save alone.
	const [form, setForm] = useState(() => toForm(customer));
	const update = useUpdateCustomer();
	const { data: orders = [], isPending } = useCustomerOrders(customer.id);
	const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
	const nameMissing = !form.name.trim();
	const link = useLinkMessenger();
	const [chat, setChat] = useState(customer.messenger_psid ? { psid: customer.messenger_psid, name: customer.messenger_name } : null);
	const [linking, setLinking] = useState(false);
	const [giving, setGiving] = useState(false);
	const { isAdmin } = useAuth();
	const { data: coupons } = useCustomerCoupons(customer.id, isAdmin);

	// c: a chat from messenger_chats, or null to unlink.
	const linkTo = async (c) => {
		try {
			await link.mutateAsync({
				customerId: customer.id,
				psid: c?.psid ?? null,
			});
		} catch {
			return; // the shared handler has shown the error
		}
		setChat(c ? { psid: c.psid, name: c.messenger_name || "Messenger customer" } : null);
		setLinking(false);
	};

	const save = async () => {
		if (nameMissing) return;
		try {
			await update.mutateAsync({
				id: customer.id,
				data: { ...form, name: form.name.trim() },
			});
		} catch {
			return; // the shared handler has shown the error; keep the sheet
		}
		showToast.success("Customer saved");
		onClose();
	};

	const dishes = (o) =>
		(o.order_lines || [])
			.filter((l) => l.kind === "item")
			.map((l) => `${l.quantity}x ${l.name_burmese || l.name_english}`)
			.join(", ");

	if (giving) return <GiveCoupon customer={customer} onClose={() => setGiving(false)} />;

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={customer.name}
			description={`${customer.total_orders ?? 0} orders · last ${lastOrderLabel(customer.last_order_at)}`}
			footer={
				!linking && (
					<>
						{onNewDelivery && (
							<Button variant="secondary" onClick={() => onNewDelivery({ ...customer, ...form })}>
								New delivery
							</Button>
						)}
						<Button onClick={save} loading={update.isPending} disabled={nameMissing}>
							Save
						</Button>
					</>
				)
			}>
			{linking ? (
				<MessengerChats customer={customer} onBack={() => setLinking(false)} onLink={linkTo} linking={link.isPending} />
			) : (
				<>
					<Field label="Name (required)" value={form.name} onChange={set("name")} error={nameMissing ? "Enter a name" : undefined} />
					<Field label="Phone" inputMode="tel" value={form.phone} onChange={set("phone")} />
					<Field label="Building" value={form.building_info} onChange={set("building_info")} />
					<Field label="Address" value={form.delivery_address} onChange={set("delivery_address")} />
					<Field label="Usual notes" value={form.default_notes} onChange={set("default_notes")} />
					<p className="text-sm">
						<span className="text-muted">Last fee </span>
						<span className="font-semibold">{customer.last_delivery_fee > 0 ? formatBaht(customer.last_delivery_fee) : "None yet"}</span>
					</p>

					<p className={label}>Messenger</p>
					{chat ? (
						<div className="flex items-center justify-between gap-2">
							<span className="text-sm">{chat.name}</span>
							<Button variant="ghost" size="sm" onClick={() => linkTo(null)} loading={link.isPending}>
								Unlink
							</Button>
						</div>
					) : (
						<Button variant="secondary" size="sm" onClick={() => setLinking(true)}>
							Link a Messenger chat
						</Button>
					)}

					{isAdmin && (
						<>
							<div className={`${label} flex items-center justify-between`}>
								<span>Coupons</span>
								<Button variant="secondary" size="sm" onClick={() => setGiving(true)}>
									Give coupon
								</Button>
							</div>
							<ul className="divide-y divide-base-200 text-sm">
								{(coupons?.given ?? []).map((g) => (
									<li key={g.id} className="py-2">
										<span className="block font-semibold">{`฿${Number(g.amount)}${g.note ? ` · ${g.note}` : ""}`}</span>
										<span className="block text-xs text-muted">{`From ${g.given_by}${g.expires_on ? ` · until ${dayMonth(g.expires_on)}` : ""}`}</span>
									</li>
								))}
								{Array.from({ length: Math.max(0, coupons?.stamp?.coupons ?? 0) }, (_, i) => (
									<li key={`s${i}`} className="py-2 font-semibold">{`฿${Number(coupons.stamp.value)} · stamp card`}</li>
								))}
								{coupons && !coupons.given?.length && !(coupons.stamp?.coupons > 0) && <li className="py-2 text-muted">None waiting</li>}
							</ul>
						</>
					)}

					{customer.favorite_items?.length > 0 && (
						<>
							<p className={label}>Favourite dishes</p>
							<p className="text-sm">{customer.favorite_items.map((f) => `${f.name} ×${f.count}`).join(", ")}</p>
						</>
					)}
					{customer.frequent_notes?.length > 0 && (
						<>
							<p className={label}>Common notes</p>
							<p className="text-sm text-note">{customer.frequent_notes.map((n) => `${n.note} ×${n.count}`).join(", ")}</p>
						</>
					)}

					<p className={label}>Last orders</p>
					{isPending ? (
						<div className="skeleton h-12 rounded-field" />
					) : orders.length === 0 ? (
						<p className="text-sm text-muted">No orders yet</p>
					) : (
						<ul className="divide-y divide-base-200">
							{orders.map((o) => (
								<li key={o.id} className="py-2 text-sm">
									<span className="flex justify-between gap-2">
										<span className="text-muted">
											{lastOrderLabel(o.created_at)} · <span className="font-mono text-xs">{o.order_number}</span>
											{o.pos_order_status === "cancelled" && " · Cancelled"}
										</span>
										<span className="tabular-nums">{formatBaht(o.total_amount)}</span>
									</span>
									<span className="block truncate">{dishes(o)}</span>
								</li>
							))}
						</ul>
					)}
				</>
			)}
		</Sheet>
	);
};

// A saved customer: edit their details, see their history, or start a delivery for them.
// Mounted only while open, so each opening starts from the customer's saved details.
const CustomerSheet = ({ customer, ...rest }) => (customer ? <Body key={customer.id} customer={customer} {...rest} /> : null);

export default CustomerSheet;
