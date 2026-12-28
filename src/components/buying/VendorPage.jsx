import { useState } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { Check, Shuffle } from "lucide-react";
import { useBoard, useBuyItems, useCloseRound, useHandOver, useOrderRound, useStartCount } from "../../queries/buying";
import { useStaffDirectory } from "../../queries/employees";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { ArrivalForm } from "./ArrivalPage";
import { EmergencyPage } from "./EmergencyPage";
import { ArrivesSheet, MessageSheet } from "./OrderSheets";
import { PaySheet } from "./PaySheet";
import { amount, arrivedText, leftText, messageFor, names, nextText, plural, whenText } from "./buyingLogic";
import { Bar, Empty, H3, Head, TickRow, card, listRow } from "./parts";
import { useDraft } from "./useDraft";

const ItemList = ({ rows }) => (
	<ul className={card}>
		{rows.map(({ id, name, right }) => (
			<li key={id} className={`flex min-h-14 items-center justify-between gap-3 px-4 py-2 ${listRow}`}>
				<span className="text-base font-semibold leading-[1.7]">{name}</span>
				<span className="flex-none text-[15px] text-muted">{right}</span>
			</li>
		))}
	</ul>
);

// No round open: what would be counted, and a count started by hand.
const Idle = ({ vendor }) => {
	const go = useNavigate();
	const start = useStartCount();
	const items = (useBuyItems().data ?? []).filter((i) => i.vendor_id === vendor.id);
	const who = Object.fromEntries((useStaffDirectory().data ?? []).map((e) => [e.id, e.name]));
	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={vendor.name} sub={nextText(vendor)} right={plural(items.length)} />
			{items.length > 0 && <ItemList rows={items.map((i) => ({ id: i.id, name: i.name_my, right: who[i.employee_id] ?? "Nobody" }))} />}
			<Bar>
				<Button loading={start.isPending} disabled={!items.length} onClick={() => start.mutate(vendor.id, { onSuccess: (id) => go({ to: "/buying/$id", params: { id }, replace: true }) })}>
					Start count now
				</Button>
			</Bar>
		</div>
	);
};

// Who has counted (or checked what arrived), with a random handover for anyone who hasn't.
const People = ({ round, word }) => {
	const hand = useHandOver();
	const [said, setSaid] = useState("");
	const handOver = (p) =>
		hand.mutate(
			{ round: round.id, employee: p.id },
			{ onSuccess: ({ moved, to }) => setSaid(moved ? `${p.name}'s ${plural(moved)} went to ${names(to)}.` : "Nobody else is here to take them.") },
		);
	return (
		<>
			{said && (
				<p className="mx-1 mb-3 text-sm text-muted" role="status">
					{said}
				</p>
			)}
			<ul className={card}>
				{round.people.map((p) => (
					<li key={p.id ?? "none"} className={`flex min-h-16 items-center gap-3 px-4 py-2 ${listRow}`}>
						<span className="min-w-0 flex-1">
							<b className="block text-base font-semibold">{p.name}</b>
							<span className="block text-sm text-muted">
								{plural(p.items)}
								{p.done ? "" : `, not ${word} yet`}
							</span>
						</span>
						{p.done ? (
							<Check className="size-6 flex-none text-success" aria-label={word === "counted" ? "Counted" : "Checked"} />
						) : (
							<button
								type="button"
								aria-label={`Hand over ${p.name}'s items`}
								disabled={hand.isPending}
								onClick={() => handOver(p)}
								className="press flex h-11 flex-none items-center gap-2 rounded-field bg-base-200 px-3 text-[15px] font-semibold">
								<Shuffle className="size-4" aria-hidden />
								Hand over
							</button>
						)}
					</li>
				))}
			</ul>
			{round.off.map((o) => (
				<p key={o.name} className="mx-1 mt-3 text-sm text-muted">
					{o.name} is off today. Items went to {names(o.to)}.
				</p>
			))}
		</>
	);
};

const Counting = ({ round }) => {
	const waiting = round.people.filter((p) => !p.done);
	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={round.vendor} sub={`Order ${whenText(`${round.order_on}T${round.order_at}:00+07:00`)}`} right={`${round.people.length - waiting.length} of ${round.people.length} counted`} />
			<People round={round} word="counted" />
			<Bar>
				<Button disabled>Waiting for {waiting.length === 1 ? waiting[0].name : `${waiting.length} staff`}</Button>
			</Bar>
		</div>
	);
};

const Ready = ({ round, onDone }) => {
	const [got, put, clear] = useDraft(`buy-order-${round.id}`);
	const [step, setStep] = useState(null);
	const order = useOrderRound();
	const close = useCloseRound();
	const own = !round.by_message; // ordered in their app or shop: a tick list
	const list = round.lines.filter((l) => l.need > 0).map((l) => ({ ...l, qty: got[l.item]?.qty ?? l.need, done: Boolean(got[l.item]?.done) }));
	const rest = list.filter((l) => !l.done);
	const finish = {
		onSuccess: () => {
			clear();
			onDone();
		},
	};
	const save = (arrives) =>
		order.mutate({ round: round.id, arrives, lines: list.map((l) => ({ item: l.item, qty: l.qty, bought: own ? l.done : l.qty > 0 })) }, finish);
	const closeRound = () => close.mutate(round.id, finish);
	const sections = own
		? [
				["Missed on the last trip", rest.filter((l) => l.missed)],
				["To buy", rest.filter((l) => !l.missed)],
				["Bought", list.filter((l) => l.done)],
			]
		: [["To order", list]];

	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head
				title={round.vendor}
				sub={round.emergency ? "Buy from Lotus, Grab or any app" : "Everyone counted"}
				right={own && list.length ? `${list.length - rest.length} of ${list.length}` : plural(list.length)}
			/>
			{!list.length && <Empty title="Nothing to buy this time" />}
			{sections.map(
				([title, rows]) =>
					rows.length > 0 && (
						<section key={title} className="mb-5">
							<H3>{title}</H3>
							<ul className={card}>
								{rows.map((l) => (
									<TickRow
										key={l.item}
										tick={own}
										name={l.my}
										sub={round.emergency ? `Added by ${l.added_name}` : leftText(l)}
										label="Bought"
										qty={l.qty}
										unit={l.buy_unit}
										done={l.done}
										onTick={() => put(l.item, { done: !l.done })}
										onQty={(qty) => put(l.item, { qty })}
									/>
								))}
							</ul>
						</section>
					),
			)}
			{list.length > 0 && (
				<button
					type="button"
					disabled={close.isPending}
					onClick={() => window.confirm(`Close ${round.vendor} without ordering? The counts are not used.`) && closeRound()}
					className="press mx-auto block h-11 px-3 text-[15px] text-muted underline underline-offset-4">
					Close without ordering
				</button>
			)}
			<Bar>
				{!list.length ? (
					<Button loading={close.isPending} onClick={closeRound}>
						Close
					</Button>
				) : own ? (
					<Button disabled={!list.some((l) => l.done && l.qty > 0)} onClick={() => setStep("when")}>
						{rest.length && rest.length < list.length ? `Ordered, keep ${rest.length} for next time` : "Ordered"}
					</Button>
				) : (
					<Button disabled={!list.some((l) => l.qty > 0)} onClick={() => setStep("message")}>
						See message
					</Button>
				)}
			</Bar>
			<MessageSheet vendor={round.vendor} text={messageFor(round, list)} open={step === "message"} onClose={() => setStep(null)} onSent={() => setStep("when")} />
			<ArrivesSheet open={step === "when"} onClose={() => setStep(null)} onSave={save} busy={order.isPending} />
		</div>
	);
};

// Ordered or arrived: who still has to check, and the way to finish it without them.
const OnTheWay = ({ round, onDone }) => {
	const [step, setStep] = useState(null);
	const arrived = round.state === "arrived";
	const lines = round.lines.filter((l) => l.order_qty > 0);
	const open = lines.filter((l) => l.came_qty == null).map((l) => ({ item: l.item, my: l.my, unit: l.buy_unit, ordered: l.order_qty }));
	if (step === "check" && open.length) return <ArrivalForm round={round.id} vendor={round.vendor} arrivesAt={round.arrives_at} lines={open} onDone={onDone} />;
	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={round.vendor} sub={arrived ? arrivedText(round) : `Arrives ${whenText(round.arrives_at)}`} right={plural(lines.length)} />
			{!arrived && (
				<section className="mb-5">
					<People round={round} word="checked" />
				</section>
			)}
			<H3>Ordered</H3>
			<ItemList rows={lines.map((l) => ({ id: l.item, name: l.my, right: l.came_qty != null && l.came_qty < l.order_qty ? `${l.came_qty} of ${amount(l.order_qty, l.buy_unit)}` : amount(l.order_qty, l.buy_unit) }))} />
			<Bar>{arrived ? <Button onClick={() => setStep("pay")}>Pay</Button> : <Button variant="secondary" onClick={() => setStep("check")}>Check it yourself</Button>}</Bar>
			{step === "pay" && <PaySheet round={round} onClose={() => setStep(null)} />}
		</div>
	);
};

// One vendor: $id is its open round, or the vendor when nothing is open.
export const VendorPage = () => {
	const { id } = useParams({ strict: false });
	const go = useNavigate();
	const { data, error, refetch } = useBoard();
	const round = data?.rounds.find((r) => r.id === id);
	const vendor = data?.vendors.find((v) => v.id === id);
	useShellHeader({ backTo: "/buying", backLabel: "Buying", title: round?.vendor ?? vendor?.name ?? "" });
	const home = () => go({ to: "/buying" });
	if (error && !data) return <ErrorState title="Couldn't load this order" onRetry={refetch} />;
	if (!data) return <SkeletonRows count={8} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	if (vendor) return <Idle vendor={vendor} />;
	if (!round)
		return (
			<Empty title="This order is finished">
				<Button variant="secondary" onClick={home}>
					Go back
				</Button>
			</Empty>
		);
	if (round.state === "counting") return round.emergency ? <EmergencyPage home="/buying" /> : <Counting round={round} />;
	if (round.state === "ready") return <Ready key={round.id} round={round} onDone={home} />;
	return <OnTheWay round={round} onDone={home} />;
};
