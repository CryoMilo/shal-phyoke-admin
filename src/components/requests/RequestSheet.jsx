import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, Bike, Check, Hand, Hourglass } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { posAct } from "../../api/requests";
import { useStockChecks } from "../../queries/requests";
import { formatBaht } from "../../utils/money";
import { showToast } from "../../utils/toastUtils";
import { CountBar } from "./CountBar";
import { stockPending, tileOf } from "./requestLogic";
import { StageTag } from "./RequestTile";

// Quick fees, as Telegram's fee buttons were (approved mockup call), plus a number of your own.
const QUICK_FEES = [20, 29];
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
const Spin = () => <span className="size-3 rounded-full border-2 border-base-content border-r-transparent" />;
const OK = "bg-success/25 text-success-content";

const Lines = ({ r }) => {
	const q = r.quote ?? {};
	return (
		<div className="mt-1 border-y border-base-300 py-2">
			{(q.lines ?? []).map((l, i) => (
				<div key={i}>
					<div className="flex items-baseline gap-2 py-0.5 text-sm">
						<span className="w-[18px] font-extrabold">{l.quantity}</span>
						<span className="flex-1">{l.name_burmese || l.name_english}</span>
						<span className="tabular-nums text-base-content/75">{formatBaht(l.line_total)}</span>
					</div>
					{l.note && <div className="pl-[26px] text-[13px] text-note">"{l.note}"</div>}
				</div>
			))}
			{r.notes?.text && <div className="pl-[26px] text-[13px] text-base-content/70">"{r.notes.text}"</div>}
			{Number(q.delivery_fee) > 0 && (
				<div className="flex gap-2 py-0.5 text-[13px] text-base-content/70">
					<span className="w-[18px]" />
					<span className="flex-1">Delivery</span>
					<span className="tabular-nums">{formatBaht(q.delivery_fee)}</span>
				</div>
			)}
			{Number(q.discount) > 0 && (
				<div className="flex gap-2 py-0.5 text-[13px] text-base-content/70">
					<span className="w-[18px]" />
					<span className="flex-1">Coupon</span>
					<span className="tabular-nums">−{formatBaht(q.discount)}</span>
				</div>
			)}
			<div className="flex gap-2 pt-1.5 text-[15px] font-extrabold">
				<span className="w-[18px]" />
				<span className="flex-1">Total</span>
				<span className="tabular-nums">{formatBaht(q.total ?? 0)}</span>
			</div>
		</div>
	);
};

// One request's sheet: to approve (stock count, fee, Approve), waiting for payment, slip to check (Confirm payment), and Cancel at any stage.
export function RequestSheet({ r, onClose }) {
	const client = useQueryClient();
	const now = useSeconds(!!r);
	const [busy, setBusy] = useState(null);
	const [cancelling, setCancelling] = useState(false);
	const [reason, setReason] = useState("");
	const [fee, setFee] = useState("");
	const [changeFee, setChangeFee] = useState(false);
	const handed = !!r && r.status === "approval_wait" && r.count_with === "admin" && stockPending(r);
	const check = (useStockChecks(handed).data ?? []).find((c) => c.id === r?.id);

	useEffect(() => {
		setCancelling(false);
		setReason("");
		setFee("");
		setChangeFee(false);
	}, [r?.id]);

	if (!r) return <Sheet open={false} onOpenChange={onClose} title="" />;

	const act = async (route, body, done) => {
		setBusy(route);
		try {
			for (const b of Array.isArray(body) ? body : [body]) await posAct(route, { draft: r.id, ...b });
			if (done) showToast.success(done);
			if (route !== "fee" && route !== "count") onClose();
		} catch (e) {
			if (e.code === "no_longer" || e.code === "not_yours") {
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
	const sub = [r.fulfilment === "pickup" ? "Pickup" : "Delivery", r.fulfilment === "pickup" ? null : r.address, r.phone].filter(Boolean).join(" · ");

	if (cancelling)
		return (
			<Sheet
				open
				onOpenChange={(o) => !o && onClose()}
				title={`Cancel ${name}'s order?`}
				description="The customer gets this in Messenger."
				footer={
					<>
						<Button variant="secondary" loading={busy === "cancel" && !reason.trim()} disabled={!!busy} onClick={() => act("cancel", {}, "Order cancelled")}>
							No reason
						</Button>
						<Button variant="danger" className="flex-[1.6]" loading={busy === "cancel" && !!reason.trim()} disabled={!!busy || !reason.trim()} onClick={() => act("cancel", { reason }, "Order cancelled")}>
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
	const delivery = r.fulfilment === "delivery";
	const approvable = !pending && (!delivery || r.fee_done === true);
	const why = !approvable && `Waiting for ${[pending && "the stock count", delivery && !r.fee_done && "the fee"].filter(Boolean).join(" and ")}`;
	const done = t.tone === "done";
	const cancelBtn = !done && (
		<Button variant="danger" disabled={!!busy} onClick={() => setCancelling(true)}>
			Cancel…
		</Button>
	);

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={name}
			description={sub}
			action={<StageTag tone={t.tone}>{STAGE[r.status] ?? t.badge}</StageTag>}
			footer={
				done ? null : r.status === "approval_wait" ? (
					<>
						{cancelBtn}
						<Button className="flex-[1.6]" disabled={!approvable || !!busy} loading={busy === "approve"} onClick={() => act("approve", {}, "Approved: the customer can pay now")}>
							Approve
						</Button>
					</>
				) : r.status === "slip_wait" ? (
					<>
						{cancelBtn}
						<Button className="flex-[1.6]" disabled={!!busy} loading={busy === "paid"} onClick={() => act("paid", {}, "Payment confirmed: order sent to Active orders")}>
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
				<Lines r={r} />
			</div>

			{done && <p className="mt-3 text-sm text-muted">{r.status === "expired" ? "No slip arrived in 30 minutes." : r.cancel_reason || "Cancelled with no reason."}</p>}

			{r.status === "approval_wait" && (
				<>
					{handed ? (
						<>
							<div className="mt-3 flex items-center gap-2 rounded-field bg-secondary/20 px-3 py-2 text-[13px] font-medium text-secondary-content">
								<Hand className="size-4 flex-none" aria-hidden />
								Staff didn't count in 2 minutes. Count it yourself.
							</div>
							{check && (
								<CountBar
									inline
									check={check}
									title="Stock check"
									clock={r.count_at ? clock(now - Date.parse(r.count_at)) : null}
									busy={busy === "count"}
									onSend={(rows) => act("count", rows, "Count sent")}
								/>
							)}
						</>
					) : (
						<>
							<div className="mb-1.5 mt-3.5 text-xs font-semibold text-muted">Checks</div>
							{pending ? (
								<Chk
									tone="bg-base-300"
									icon={<Spin />}
									title="Stock"
									sub={`Staff are counting ${r.asks.filter((a) => a.answer === null).length} item${r.asks.filter((a) => a.answer === null).length === 1 ? "" : "s"}`}
									right={r.count_at && <span className="font-mono text-xs font-semibold text-muted">{clock(now - Date.parse(r.count_at))}</span>}
								/>
							) : (
								<Chk tone={OK} icon={<Check className="size-4" aria-hidden />} title="Stock" sub={(r.asks ?? []).length ? "Counted: enough" : "No dish here needs a count"} />
							)}
						</>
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
									{QUICK_FEES.map((f) => (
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
					{why && <p className="mt-3 text-right text-xs text-muted">{why}</p>}
				</>
			)}
		</Sheet>
	);
}
