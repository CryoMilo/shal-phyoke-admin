import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useBuyItems } from "../../queries/buying";
import { arrivedText, checkerText, hereText, nextText, plural, whenText } from "./buyingLogic";
import { H3, Low, card } from "./parts";
import { PaySheet } from "./PaySheet";
import { TapRow } from "./TapRow";

// Under a count or an order: what is below the amount kept, and what staff want anyway.
const Flags = ({ round }) => {
	const low = round.lines.filter((l) => l.low).length;
	const want = round.state === "ready" ? round.lines.filter((l) => l.buy_name && !l.low).length : 0;
	if (!low && !want) return null;
	return (
		<span className="flex flex-wrap items-center gap-x-1.5">
			{low > 0 && (
				<>
					<Low />
					{plural(low)}
					{round.state === "counting" ? " so far" : want ? ", " : ""}
				</>
			)}
			{want > 0 && (low ? `staff want ${want} more` : `Staff want ${plural(want)}`)}
		</span>
	);
};

const OPEN = ["counting", "ready", "arrived"];

export const Overview = ({ board }) => {
	const go = useNavigate();
	const items = useBuyItems().data ?? [];
	const [payId, setPayId] = useState(null);
	const open = (id) => go({ to: "/buying/$id", params: { id } });
	const todo = board.rounds.filter((r) => OPEN.includes(r.state));
	const ordered = board.rounds.filter((r) => r.state === "ordered");
	const busy = new Set(board.rounds.map((r) => r.vendor_id));
	const idle = board.vendors.filter((v) => !busy.has(v.id));
	// A count only opens by itself once every item of the vendor has a person.
	const idleText = (v) => {
		const nobody = items.filter((i) => i.vendor_id === v.id && !i.employee_id).length;
		return nobody ? `${plural(nobody)} ${nobody === 1 ? "needs someone to count it" : "need someone to count them"}` : nextText(v);
	};
	const paying = todo.find((r) => r.id === payId);

	const row = (r) => {
		if (r.state === "arrived") return <TapRow key={r.id} title={r.vendor} sub={arrivedText(r)} right="Pay" strong onClick={() => setPayId(r.id)} />;
		const people = r.people ?? [];
		const waiting = people.filter((p) => !p.done).length;
		const ready = r.state === "ready";
		return (
			<TapRow
				key={r.id}
				title={r.vendor}
				sub={
					<>
						{ready ? `Everyone ${r.emergency ? "answered" : "counted"}. Ready to order` : `Waiting for ${waiting} of ${people.length} staff`}
						<Flags round={r} />
					</>
				}
				right={ready ? "Order" : ""}
				strong={ready}
				onClick={() => open(r.id)}
			/>
		);
	};

	const onTheWay = (r) => {
		if (r.here_at) return <TapRow key={r.id} title={r.vendor} sub={<><span className="block">{hereText(r)}</span>Check: {checkerText(r)}</>} onClick={() => open(r.id)} />;
		if (new Date(r.arrives_at) > new Date()) return <TapRow key={r.id} title={r.vendor} sub={`Arrives ${whenText(r.arrives_at)}`} onClick={() => open(r.id)} />;
		return (
			<TapRow
				key={r.id}
				title={r.vendor}
				sub={<span className="font-semibold text-error">Due {whenText(r.arrives_at)}, not here yet</span>}
				right="It's here"
				strong
				onClick={() => go({ to: "/buying/$id", params: { id: r.id }, state: { here: true } })}
			/>
		);
	};

	return (
		<>
			{todo.length > 0 && (
				<>
					<H3>To do</H3>
					<ul className={`${card} mb-6`}>{todo.map(row)}</ul>
				</>
			)}
			{ordered.length + idle.length > 0 && (
				<>
					<H3>Coming up</H3>
					<ul className={card}>
						{ordered.map(onTheWay)}
						{idle.map((v) => (
							<TapRow key={v.id} title={v.name} sub={idleText(v)} onClick={() => open(v.id)} />
						))}
					</ul>
				</>
			)}
			{paying && <PaySheet round={paying} onClose={() => setPayId(null)} />}
		</>
	);
};
