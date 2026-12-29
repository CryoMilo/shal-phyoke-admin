import { useState } from "react";
import { useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { Check, Volume2 } from "lucide-react";
import { useBoard, useBuyItems, useCloseRound, useIsHere, useOrderRound, useStartCount } from "../../queries/buying";
import { useStaffDirectory } from "../../queries/employees";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Sheet } from "../ui/Sheet";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { ArrivalForm } from "./ArrivalPage";
import { CountForm } from "./CountPage";
import { EmergencyPage } from "./EmergencyPage";
import { ArrivesSheet, MessageSheet } from "./OrderSheets";
import { PaySheet } from "./PaySheet";
import { amount, arrivedText, checkerText, hereText, leftText, messageFor, nextText, personText, plural, whenText } from "./buyingLogic";
import { Bar, Empty, H3, Head, ItemList, LowLine, TickRow, card, listRow } from "./parts";
import { useDraft } from "./useDraft";
import { usePlay } from "./usePlay";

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

// Who has counted, and who volunteered. onCount: an admin counts it for them.
const People = ({ round, onCount }) => (
	<ul className={card}>
		{round.people.map((p) => (
			<li key={p.id ?? "none"} className={`flex min-h-16 items-center gap-3 px-4 py-2 ${listRow}`}>
				<span className="min-w-0 flex-1">
					<b className="block text-base font-semibold">{p.name}</b>
					<span className="block text-sm text-muted">{personText(p)}</span>
				</span>
				{p.done ? (
					<Check className="size-6 flex-none text-success" aria-label="Counted" />
				) : (
					<button type="button" aria-label={`Count ${p.name}'s items`} onClick={() => onCount(p)} className="press h-11 flex-none rounded-field bg-base-200 px-3 text-[15px] font-semibold">
						Count it
					</button>
				)}
			</li>
		))}
	</ul>
);

const Counting = ({ round }) => {
	const [person, setPerson] = useState(null); // whose items the admin is counting
	const waiting = round.people.filter((p) => !p.done);
	const low = round.lines.filter((l) => l.low);
	const theirs = person ? round.lines.filter((l) => l.person === person.id && !l.counted) : [];
	if (theirs.length)
		return (
			<>
				<p className="mx-auto mb-3 max-w-xl px-1 text-sm text-muted">
					{person.name}&apos;s items.{" "}
					<button type="button" onClick={() => setPerson(null)} className="press -my-3 py-3 underline underline-offset-4">
						Go back
					</button>
				</p>
				<CountForm round={round.id} lines={theirs.map((l) => ({ ...l, buy: Boolean(l.buy_name) }))} onDone={() => setPerson(null)} />
			</>
		);
	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={round.vendor} sub={`Order ${whenText(`${round.order_on}T${round.order_at}:00+07:00`)}`} right={`${round.people.length - waiting.length} of ${round.people.length} counted`} />
			<People round={round} onCount={setPerson} />
			{low.length > 0 && (
				<section className="mt-5">
					<H3>Low so far</H3>
					<ul className={card}>
						{low.map((l) => (
							<li key={l.item} className={`px-4 py-2 ${listRow}`}>
								<b className="block text-base font-semibold leading-[1.7]">{l.my}</b>
								<span className="text-sm text-muted">
									<LowLine line={l} />
								</span>
							</li>
						))}
					</ul>
				</section>
			)}
			<Bar>
				<Button disabled>Waiting for {waiting.length === 1 ? waiting[0].name : `${waiting.length} staff`}</Button>
			</Bar>
		</div>
	);
};

// Why it is on the list: who asked for it, and what is left.
const Why = ({ line, mark }) => {
	if (!line.buy_name) return line.low ? <LowLine line={line} mark={mark} /> : leftText(line);
	if (!line.low) return [`${line.buy_name} says buy`, leftText(line)].join(", ");
	return (
		<>
			{line.buy_name} says buy
			<LowLine line={line} />
		</>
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
	// Emergency items are added by name, never counted. Everything else is here because staff said so or it is low.
	const reasons = (some) =>
		round.emergency
			? [["To buy", some]]
			: [
					["Staff say buy", some.filter((l) => l.buy_name)],
					["Low, below what you keep", some.filter((l) => !l.buy_name)],
				];
	const sections = own
		? [["Missed on the last trip", rest.filter((l) => l.missed)], ...reasons(rest.filter((l) => !l.missed)), ["Bought", list.filter((l) => l.done)]]
		: reasons(list);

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
										sub={round.emergency ? `Added by ${l.added_name}` : <Why line={l} mark={!title.startsWith("Low")} />}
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

// Starts the check: a person is picked and the shop hears it.
const HereSheet = ({ round, checker, open, onClose }) => {
	const here = useIsHere();
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title={`Is ${round.vendor} here?`}
			footer={
				<>
					<Button variant="danger" onClick={onClose}>
						Cancel
					</Button>
					<Button loading={here.isPending} onClick={() => here.mutate(round.id, { onSuccess: onClose })}>
						It&apos;s here
					</Button>
				</>
			}>
			<p className="pb-2 text-base leading-[1.7]">
				{checker ? (
					<>
						<b className="font-semibold">{checker}</b> will be asked to check it, and the shop speaker plays the {round.vendor} sound.
					</>
				) : (
					`Nobody can check it now, so check it yourself. The shop speaker plays the ${round.vendor} sound.`
				)}
			</p>
		</Sheet>
	);
};

// Ordered, here or arrived: It's here, who checks it, and the way to finish it without them.
const OnTheWay = ({ round, checker, onDone }) => {
	const { state } = useLocation();
	const [step, setStep] = useState(state?.here ? "here" : null); // Buying asks at once for one that is due
	const [play, playing] = usePlay();
	const here = Boolean(round.here_at);
	const arrived = round.state === "arrived";
	const lines = round.lines.filter((l) => l.order_qty > 0);
	const open = lines.filter((l) => l.came_qty == null).map((l) => ({ item: l.item, my: l.my, unit: l.buy_unit, ordered: l.order_qty, person: l.person, from_name: l.from_name }));
	if (step === "check" && open.length) return <ArrivalForm round={round.id} lines={open} onDone={onDone} />;
	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={round.vendor} sub={arrived ? arrivedText(round) : here ? hereText(round) : `Arrives ${whenText(round.arrives_at)}`} right={plural(lines.length)} />
			{!arrived && here && (
				<section className="mb-5">
					<H3>Checking now</H3>
					<div className={`${card} flex min-h-16 items-center justify-between gap-3 px-4`}>
						<b className="min-w-0 text-base font-semibold">{checkerText(round)}</b>
						<button type="button" disabled={playing} onClick={() => play(round.sound, round.vendor)} className="press flex h-11 flex-none items-center gap-2 rounded-field bg-base-200 px-3 text-[15px] font-semibold">
							<Volume2 className="size-5" aria-hidden />
							Play again
						</button>
					</div>
				</section>
			)}
			<H3>Ordered</H3>
			<ItemList rows={lines.map((l) => ({ id: l.item, name: l.my, right: l.came_qty != null && l.came_qty < l.order_qty ? `${l.came_qty} of ${amount(l.order_qty, l.buy_unit)}` : amount(l.order_qty, l.buy_unit) }))} />
			<Bar>
				{arrived ? (
					<Button onClick={() => setStep("pay")}>Pay</Button>
				) : here ? (
					<Button variant="secondary" onClick={() => setStep("check")}>Check it yourself</Button>
				) : (
					<Button onClick={() => setStep("here")}>It&apos;s here</Button>
				)}
			</Bar>
			<HereSheet round={round} checker={checker} open={step === "here" && !here && !arrived} onClose={() => setStep(null)} />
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
	return <OnTheWay key={round.id} round={round} checker={data.next_checker} onDone={home} />;
};
