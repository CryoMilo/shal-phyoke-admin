import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Bell, Bike, Check, Hourglass, MapPin, Phone, Tag, Timer } from "lucide-react";
import CopyableText from "../common/CopyableText";
import ComboMembers from "../orders/ComboMembers";
import { GeneralNotes } from "../orders/GeneralNotes";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { posAct } from "../../api/requests";
import { useOrderPage } from "../../queries/pillow";
import { DEFAULT_FEES } from "../settings/orderPageSettings";
import { formatBaht } from "../../utils/money";
import { showToast } from "../../utils/toastUtils";
import { NameTag } from "../customers/CustomerLine";
import CustomerPicker from "../customers/CustomerPicker";
import MergeStep from "../customers/MergeStep";
import { AskWho, WhoRow } from "./RequestCustomer";
import { linkMessenger, mergeCustomers, mergeError } from "../../api/customers";
import { stockPending, tileOf } from "./requestLogic";
import { StageTag } from "./RequestCard";
import { ReviseStep } from "./ReviseStep";

// Quick fees, as Telegram's fee buttons were (approved mockup call), plus a number of your own.
const STAGE = { approval_wait: "To approve", pay_wait: "Waiting for payment", slip_wait: "Slip to check" };

const clock = (ms) => {
	const s = Math.max(0, Math.floor(ms / 1000));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const hhmm = (t) => new Date(t).toLocaleTimeString("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });

const useSeconds = (on) => {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!on) return;
		const id = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(id);
	}, [on]);
	return now;
};

const Chk = ({ icon, tone, title, sub, right, className = "" }) => (
	<div className={`mt-2 flex items-center gap-2.5 rounded-box bg-base-200 px-3 py-2.5 text-sm ${className}`}>
		<span className={`grid size-7 flex-none place-items-center rounded-lg ${tone}`}>{icon}</span>
		<span className="flex-1 leading-snug">
			{title}
			{sub && <small className="block text-xs text-muted">{sub}</small>}
		</span>
		{right}
	</div>
);
const Spin = () => <span className="size-3 animate-spin rounded-full border-2 border-base-content border-r-transparent" />;
const OK = "bg-success/25 text-success-content";

// What the shop reads, as on an Active order card: phone and address (tap to copy), special request, lines, totals.
const Order = ({ r }) => {
	const q = r.quote && !r.quote.error ? r.quote : null;
	const lines = r.lines ?? [];
	const total = q ? q.total : lines.reduce((s, l) => s + Number(l.total), 0) + Number(r.fee ?? 0);
	return (
		<>
			{r.fulfilment === "delivery" && (r.phone || r.address) && (
				<div className="mb-3 space-y-1.5 rounded-xl bg-base-200/60 p-3 text-sm">
					{r.phone && (
						<CopyableText text={r.phone} label="phone number" className="flex w-fit" data-line>
							<span className="flex items-center gap-2 font-mono">
								<Phone className="size-3.5 text-muted" aria-hidden />
								{r.phone}
							</span>
						</CopyableText>
					)}
					{r.address && (
						<CopyableText text={r.address} label="delivery address" className="flex w-fit" data-line>
							<span className="flex items-center gap-2">
								<MapPin className="size-3.5 shrink-0 text-muted" aria-hidden />
								<span>{r.address}</span>
							</span>
						</CopyableText>
					)}
				</div>
			)}
			{r.notes?.trim() && (
				<div className="mb-3">
					<GeneralNotes notes={r.notes} />
				</div>
			)}
			<ul>
				{lines.map((l, i) => (
					<li key={i} className="flex justify-between gap-3 border-b border-base-200 py-2 text-[15px]">
						<span>
							<span>
								{l.quantity}x {l.name}
							</span>
							{(l.extras.length > 0 || l.note) && <span className="block text-xs italic text-muted">{[...l.extras, ...(l.note ? [l.note] : [])].join(", ")}</span>}
							<ComboMembers members={l.members.map((name, k) => ({ id: k, name_burmese: name, quantity: 1 }))} className="mt-0.5" />
						</span>
						<span className="tabular-nums">{formatBaht(l.total)}</span>
					</li>
				))}
			</ul>
			<div className="space-y-1 py-3 text-sm">
				{Number(q?.discount) > 0 && (
					<div className="flex justify-between text-muted">
						<span>{r.coupon ? (Number(r.discount) > 0 ? "Coupon + discount" : "Coupon") : "Discount"}</span>
						<span>-{formatBaht(q.discount)}</span>
					</div>
				)}
				{Number(r.fee) > 0 && (
					<div className="flex justify-between text-muted">
						<span>Delivery fee</span>
						<span>{formatBaht(r.fee)}</span>
					</div>
				)}
				<div className="flex items-center justify-between pt-1 text-xl font-bold">
					<span>Total</span>
					<span className="tabular-nums">{formatBaht(total)}</span>
				</div>
			</div>
		</>
	);
};

// Approve found too few left, or a dish switched off: the request is back with the customer (approved mockup, 2026-12-25).
export const ShortSheet = ({ r, items, onClose }) => (
	<Sheet
		open
		onOpenChange={(o) => !o && onClose()}
		title={r.messenger_name ?? "Customer"}
		description={`${r.fulfilment === "pickup" ? "Pickup" : "Delivery"} · To approve`}
		footer={
			<Button variant="secondary" block onClick={onClose}>
				Close
			</Button>
		}>
		<div className="mb-3 mt-3.5 flex items-center gap-2.5 rounded-box bg-error/10 p-3">
			<span className="grid size-7 flex-none place-items-center rounded-lg bg-error/25 text-error-content">
				<AlertCircle className="size-4" aria-hidden />
			</span>
			<div className="min-w-0 flex-1">
				<b>{items.some((s) => s.off) ? "Not available" : "Not enough left"}</b>
				{items.map((s) => (
					<p key={s.name} className="text-[13px] text-base-content/70">
						{s.name}: {s.off ? <b className="text-base-content">switched off</b> : <>needs {s.need}, <b className="text-base-content">{s.left} left</b></>}.
					</p>
				))}
			</div>
		</div>
		<p className="text-sm text-base-content/80">
			Not approved. The customer is asked to change the cart, and nothing has been paid. The request comes back here when they send it again.
		</p>
	</Sheet>
);

// One request's sheet: to approve (stock, fee, Approve), waiting for payment, slip to check (Confirm payment), and Cancel at any stage.
export function RequestSheet({ r, onClose }) {
	const client = useQueryClient();
	const now = useSeconds(!!r);
	const [busy, setBusy] = useState(null);
	const [cancelling, setCancelling] = useState(false);
	const [revising, setRevising] = useState(false);
	const [reason, setReason] = useState("");
	const [fee, setFee] = useState("");
	const [changeFee, setChangeFee] = useState(false);
	const [disc, setDisc] = useState("");
	const [picking, setPicking] = useState(false);
	const [other, setOther] = useState(null); // the saved customer about to be merged with this one
	const [merged, setMerged] = useState(false);
	const quickFees = useOrderPage().data?.fees ?? DEFAULT_FEES;
	const [short, setShort] = useState(null); // { r, items }: kept here, as the request leaves the list when it goes back

	useEffect(() => {
		setCancelling(false);
		setRevising(false);
		setPicking(false);
		setOther(null);
		setMerged(false);
		setReason("");
		setFee("");
		setChangeFee(false);
		setDisc(r?.discount ? String(Number(r.discount)) : "");
		// Only when another request opens: a live update must not wipe what is being typed.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [r?.id]);

	if (short)
		return (
			<ShortSheet
				{...short}
				onClose={() => {
					setShort(null);
					onClose();
				}}
			/>
		);
	if (!r) return <Sheet open={false} onOpenChange={onClose} title="" />;

	const act = async (route, body) => {
		setBusy(route);
		try {
			await posAct(route, { draft: r.id, ...body });
			if (route === "revise") showToast.success(`Sent back to ${r.messenger_name ?? "the customer"}`);
			if (route !== "fee" && route !== "match") onClose();
		} catch (e) {
			if (e.code === "short") setShort({ r, items: e.short });
			else if (e.code === "taken") showToast.error(mergeError(e.code));
			else if (e.code === "no_longer") {
				showToast.error("Already handled");
				onClose();
			} else showToast.error(e.message);
		} finally {
			setBusy(null);
			client.invalidateQueries({ queryKey: ["requests"] });
		}
	};

	const t = tileOf(r, new Date(now));
	const name = r.messenger_name ?? "Customer";
	const sub = r.fulfilment === "pickup" ? "Pickup" : ["Delivery", r.address].filter(Boolean).join(" · ");

	// The person on this request: their saved customer, or somebody who has none yet.
	const me = r.customer ?? { pending: true, name, messenger_psid: r.psid, phone: r.phone, delivery_address: r.fulfilment === "delivery" ? r.address : null };
	const merge = async (keep) => {
		const keepOld = keep.id === other.id;
		setBusy("merge");
		try {
			if (r.match_open) await posAct("match", { draft: r.id, customer: other.id, keep_old: keepOld });
			else if (r.customer) await mergeCustomers(r.customer.id, other.id, keep.id);
			else await linkMessenger(other.id, r.psid, keepOld);
			showToast.success(`Merged into ${keep.name}`);
			setMerged(true);
			setPicking(false);
		} catch (e) {
			showToast.error(mergeError(e.code) ?? e.message);
		} finally {
			setOther(null);
			setBusy(null);
			client.invalidateQueries({ queryKey: ["requests"] });
			client.invalidateQueries({ queryKey: ["customers"] });
		}
	};

	if (other) return <MergeStep x={me} y={other} busy={busy === "merge"} onCancel={() => setOther(null)} onMerge={merge} />;

	if (picking)
		return (
			<Sheet
				open
				onOpenChange={(o) => !o && onClose()}
				title={`Who is ${me.name}?`}
				description="Pick their other name"
				footer={
					<Button variant="secondary" onClick={() => setPicking(false)}>
						Back
					</Button>
				}>
				<CustomerPicker who={me} onPick={setOther} />
			</Sheet>
		);

	if (revising && r.status === "approval_wait")
		return <ReviseStep r={r} busy={busy === "revise"} onBack={() => setRevising(false)} onClose={onClose} onSend={(foods) => act("revise", { foods })} />;

	if (cancelling)
		return (
			<Sheet
				open
				onOpenChange={(o) => !o && onClose()}
				title={`Cancel ${name}'s order?`}
				description="The customer gets this in Messenger."
				footer={
					<>
						<Button variant="secondary" loading={busy === "cancel" && !reason.trim()} disabled={!!busy} onClick={() => act("cancel", {})}>
							No reason
						</Button>
						<Button variant="danger" className="flex-[1.6]" loading={busy === "cancel" && !!reason.trim()} disabled={!!busy || !reason.trim()} onClick={() => act("cancel", { reason })}>
							Cancel order
						</Button>
					</>
				}>
				<label className="mb-1.5 mt-1 block text-xs font-semibold text-muted" htmlFor="cancel-reason">
					Reason
				</label>
				<textarea
					id="cancel-reason"
					autoFocus
					value={reason}
					maxLength={500}
					onChange={(e) => setReason(e.target.value)}
					className="h-24 w-full rounded-field border-[1.5px] border-base-300 bg-base-100 px-3 py-2.5 text-[15px] leading-snug outline-none focus:border-primary"
				/>
			</Sheet>
		);

	const pending = stockPending(r);
	const uncounted = (r.asks ?? []).filter((a) => a.answer === null).length;
	const delivery = r.fulfilment === "delivery";
	const approvable = !r.match_open && !pending && (!delivery || r.fee_done === true);
	const why = r.match_open
		? "Settle the customer first"
		: !approvable && `Waiting for ${[pending && "the stock count", delivery && !r.fee_done && "the fee"].filter(Boolean).join(" and ")}`;
	const done = t.tone === "done";
	const cancelBtn = !done && (
		<Button variant="danger" disabled={!!busy} onClick={() => setCancelling(true)}>
			Cancel
		</Button>
	);

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={<NameTag c={{ name, messenger_psid: r.psid }} className="justify-center" />}
			description={sub}
			action={<StageTag tone={t.tone}>{STAGE[r.status] ?? t.badge}</StageTag>}
			footer={
				done ? null : r.status === "approval_wait" ? (
					<>
						{cancelBtn}
						<Button variant="secondary" disabled={!!busy} onClick={() => setRevising(true)}>
							Revise
						</Button>
						<Button className="flex-[1.6]" disabled={!approvable || !!busy} loading={busy === "approve"} onClick={() => act("approve", {})}>
							Approve
						</Button>
					</>
				) : r.status === "slip_wait" ? (
					<>
						{cancelBtn}
						<Button className="flex-[1.6]" disabled={!!busy} loading={busy === "paid"} onClick={() => act("paid", {})}>
							<Check className="size-4" aria-hidden />
							Confirm payment
						</Button>
					</>
				) : (
					cancelBtn
				)
			}>
			{t.reminded && (
				<div className="mt-1 flex gap-2 rounded-field bg-primary/15 px-3 py-2 text-[13px] leading-snug text-primary-content">
					<Bell className="mt-0.5 size-4 flex-none" aria-hidden />
					The customer asked the shop to hurry, {Math.max(0, Math.floor((now - Date.parse(r.reminded_at)) / 60_000))} min ago
				</div>
			)}

			{r.status === "pay_wait" && (
				<Chk
					className="bg-info/10"
					tone="bg-info/25 text-info-content"
					icon={<Hourglass className="size-4" aria-hidden />}
					title={`Approved${r.approved_by ? ` by ${r.approved_by}` : ""} at ${hhmm(r.stage_at)}`}
					sub={`Expires at ${hhmm(Date.parse(r.stage_at) + 30 * 60_000)} if no slip arrives`}
					right={<span className="font-mono text-xs font-semibold text-muted">{clock(Date.parse(r.stage_at) + 30 * 60_000 - now)}</span>}
				/>
			)}

			{r.status === "slip_wait" && r.slip_url && (
				<a href={r.slip_url} target="_blank" rel="noreferrer" className="mt-1 block overflow-hidden rounded-[14px] border border-base-300 bg-base-200">
					<img src={r.slip_url} alt="Payment slip" className="mx-auto max-h-[60dvh] w-full object-contain" />
				</a>
			)}

			<div className={r.status === "approval_wait" && !t.reminded ? "" : "mt-3"}>
				{!done && r.match_open ? (
					<AskWho r={r} busy={busy === "match"} onMerge={setOther} onNew={() => act("match", { customer: null })} />
				) : (
					!done && r.psid && <WhoRow name={name} customer={r.customer} merged={merged} onPick={() => setPicking(true)} />
				)}
				<Order r={r} />
			</div>

			{done && <p className="mt-3 text-sm text-muted">{r.status === "expired" ? "No slip arrived in 30 minutes." : r.cancel_reason || "Cancelled with no reason."}</p>}

			{r.status === "approval_wait" && (
				<>
					<div className="mb-1.5 mt-3.5 text-xs font-semibold text-muted">Checks</div>
					{pending ? (
						<Chk
							tone="bg-base-300"
							icon={<Spin />}
							title="Stock"
							sub={`${uncounted} item${uncounted === 1 ? "" : "s"} to count in Active orders`}
							right={r.count_at && <span className="font-mono text-xs font-semibold text-muted">{clock(now - Date.parse(r.count_at))}</span>}
						/>
					) : (
						!r.cooking?.length && <Chk tone={OK} icon={<Check className="size-4" aria-hidden />} title="Stock" sub={(r.asks ?? []).length ? "Counted: enough" : "No dish here needs a count"} />
					)}
					{r.cooking?.length > 0 && (
						<Chk
							tone="bg-base-300"
							icon={<Timer className="size-4" aria-hidden />}
							title={<b>Waits for the new batch</b>}
							sub={r.cooking.map((c) => (
								<span key={c.name} className="block">
									{c.name} ×{c.qty} · {Date.parse(c.until) > now ? <>ready in <b className="tabular-nums text-base-content">{clock(Date.parse(c.until) - now)}</b></> : "being counted"}
								</span>
							))}
						/>
					)}
					{delivery &&
						(r.fee_done && !changeFee ? (
							<Chk
								tone={OK}
								icon={<Check className="size-4" aria-hidden />}
								title={`Delivery fee ${formatBaht(r.fee ?? 0)}`}
								right={
									<button type="button" className="press text-xs font-semibold text-muted underline underline-offset-2" onClick={() => setChangeFee(true)}>
										Change
									</button>
								}
							/>
						) : (
							<>
								<Chk tone="bg-secondary text-secondary-content" icon={<Bike className="size-4" aria-hidden />} title="Delivery fee" sub="Not one of the listed places" />
								<div className="mt-2 flex gap-2">
									{quickFees.map((f) => (
										<button
											key={f}
											type="button"
											disabled={!!busy}
											onClick={() => act("fee", { fee: f }).then(() => setChangeFee(false))}
											className={`press h-[42px] flex-1 rounded-field border-[1.5px] text-[15px] font-bold ${r.fee === f ? "border-primary bg-primary/20 text-primary-content" : "border-base-300 bg-base-100"}`}>
											{formatBaht(f)}
										</button>
									))}
									<form
										className="flex flex-1"
										onSubmit={(e) => {
											e.preventDefault();
											if (/^\d{1,3}$/.test(fee)) act("fee", { fee: Number(fee) }).then(() => setChangeFee(false));
										}}>
										<input
											inputMode="numeric"
											enterKeyHint="done"
											aria-label="Other fee in baht"
											placeholder="Other ฿"
											value={fee}
											onChange={(e) => setFee(e.target.value.replace(/\D/g, "").slice(0, 3))}
											onBlur={(e) => e.currentTarget.form.requestSubmit()}
											className="h-[42px] w-full min-w-0 rounded-field border-[1.5px] border-base-300 bg-base-100 text-center text-[15px] font-bold outline-none placeholder:font-medium placeholder:text-muted focus:border-primary"
										/>
									</form>
								</div>
							</>
						))}
					<form
						className="mt-3 flex items-center gap-2 rounded-field border-[1.5px] border-base-300 px-3 py-1.5"
						onSubmit={(e) => {
							e.preventDefault();
							const n = Number(disc || 0);
							if (n !== Number(r.discount ?? 0)) act("discount", { amount: n });
						}}>
						<Tag className="size-4 flex-none text-muted" aria-hidden />
						<label htmlFor="req-discount" className="flex-1 text-sm font-semibold">
							Discount
						</label>
						<span className="text-sm text-muted">฿</span>
						<input
							id="req-discount"
							inputMode="numeric"
							enterKeyHint="done"
							placeholder="0"
							disabled={!!busy}
							value={disc}
							onChange={(e) => setDisc(e.target.value.replace(/\D/g, "").slice(0, 4))}
							onBlur={(e) => e.currentTarget.form.requestSubmit()}
							className="h-9 w-20 rounded-field border-[1.5px] border-base-300 bg-base-100 text-center text-[15px] font-bold outline-none focus:border-primary"
						/>
					</form>
					{why && <p className={`mt-3 text-xs text-muted ${r.match_open ? "text-center" : "text-right"}`}>{why}</p>}
				</>
			)}
		</Sheet>
	);
}
