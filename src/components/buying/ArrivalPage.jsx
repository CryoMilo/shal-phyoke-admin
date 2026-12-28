import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useMine, useSaveArrival, useSendArrival } from "../../queries/buying";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Sheet } from "../ui/Sheet";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { arrivalLines, dayText, plural } from "./buyingLogic";
import { Bar, Empty, Head, TickRow, card, listRow } from "./parts";
import { useDraft } from "./useDraft";

// lines: [{ item, my, unit, ordered }]. people: who the list can be sent to; left out for admins.
export const ArrivalForm = ({ round, vendor, arrivesAt, lines, people, onDone }) => {
	const [ticks, put, clear] = useDraft(`buy-arrival-${round}`);
	const [sheet, setSheet] = useState(null);
	const save = useSaveArrival();
	const send = useSendArrival();
	const missing = lines.filter((l) => !ticks[l.item]?.done).length;
	const none = missing === lines.length;
	const finish = {
		onSuccess: () => {
			clear();
			onDone();
		},
	};
	const saveAll = () => save.mutate({ round, lines: arrivalLines(lines, ticks) }, finish);
	const close = (o) => !o && setSheet(null);

	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={`${vendor}, ${dayText(arrivesAt)}`} sub="Tick what came. Tap an amount if it's short" right={`${lines.length - missing} of ${lines.length}`} />
			<ul className={card}>
				{lines.map((l) => {
					const t = ticks[l.item];
					const qty = t?.qty ?? l.ordered;
					return (
						<TickRow
							key={l.item}
							name={l.my}
							label="Came:"
							qty={qty}
							unit={l.unit}
							sub={qty !== l.ordered ? `Ordered ${l.ordered}` : ""}
							done={Boolean(t?.done)}
							onTick={() => put(l.item, { done: !t?.done })}
							onQty={(q) => put(l.item, { qty: q })}
						/>
					);
				})}
			</ul>
			<Bar>
				{people && (
					<Button variant="secondary" onClick={() => setSheet("send")}>
						Send to someone
					</Button>
				)}
				<Button loading={save.isPending} variant={none ? "secondary" : "primary"} onClick={() => (none ? setSheet("none") : saveAll())}>
					{none ? "Nothing came" : missing ? `Save, ${missing} didn't come` : "Save"}
				</Button>
			</Bar>
			<Sheet
				open={sheet === "none"}
				onOpenChange={close}
				title="Nothing came?"
				description={`${plural(lines.length)} will be reported as missing`}
				footer={
					<>
						<Button variant="danger" onClick={() => setSheet(null)}>
							Cancel
						</Button>
						<Button loading={save.isPending} onClick={saveAll}>
							Yes, nothing came
						</Button>
					</>
				}
			/>
			<Sheet open={sheet === "send"} onOpenChange={close} title="Who is checking?" description={`They get your ${plural(lines.length)}`}>
				<ul>
					{people?.map((p) => (
						<li key={p.id} className={listRow}>
							<button
								type="button"
								disabled={send.isPending}
								onClick={() => send.mutate({ round, to: p.id }, finish)}
								className="press flex min-h-14 w-full items-center justify-between text-left text-base font-semibold">
								{p.name}
								<ChevronRight className="size-5 text-muted" aria-hidden />
							</button>
						</li>
					))}
					{people?.length === 0 && <li className="py-6 text-center text-[15px] text-muted">Nobody else is here today</li>}
				</ul>
			</Sheet>
		</div>
	);
};

export const StaffArrivalPage = () => {
	const { roundId } = useParams({ strict: false });
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const arrival = data?.arrivals.find((a) => a.round === roundId);
	useShellHeader({ backTo: "/stock", backLabel: "Stock", title: "Arrivals" });
	if (error && !data) return <ErrorState title="Couldn't load your list" onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	if (!arrival)
		return (
			<Empty title="Nothing to check here">
				<Link to="/stock" className="text-[15px] font-semibold underline underline-offset-4">Open Stock</Link>
			</Empty>
		);
	return <ArrivalForm key={roundId} round={roundId} vendor={arrival.vendor} arrivesAt={arrival.arrives_at} lines={arrival.lines} people={data.people} onDone={() => go({ to: "/" })} />;
};
