import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { HandHelping } from "lucide-react";
import { useGiveBack, useMine, useSaveArrival } from "../../queries/buying";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Sheet } from "../ui/Sheet";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { arrivalLines, dayText, plural } from "./buyingLogic";
import { Bar, Empty, Head, HelpHead, TickRow, card } from "./parts";
import { useDraft } from "./useDraft";

// lines: [{ item, my, unit, ordered, helping, person, from_name }]. onVolunteer: left out for admins.
export const ArrivalForm = ({ round, vendor, arrivesAt, lines, onVolunteer, onDone }) => {
	const [ticks, put, clear] = useDraft(`buy-arrival-${round}`);
	const [asking, setAsking] = useState(false);
	const save = useSaveArrival();
	const back = useGiveBack();
	const missing = lines.filter((l) => !ticks[l.item]?.done).length;
	const none = missing === lines.length;
	const finish = {
		onSuccess: () => {
			clear();
			onDone();
		},
	};
	const saveAll = () => save.mutate({ round, lines: arrivalLines(lines, ticks) }, finish);
	const own = lines.filter((l) => !l.helping);
	const helping = lines.filter((l) => l.helping);
	const list = (some) => (
		<ul className={`${card} mb-5`}>
			{some.map((l) => {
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
	);

	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={`${vendor}, ${dayText(arrivesAt)}`} sub="Tick what came. Tap an amount if it's short" right={`${lines.length - missing} of ${lines.length}`} />
			{own.length > 0 && list(own)}
			{[...new Set(helping.map((l) => l.person))].map((person) => {
				const theirs = helping.filter((l) => l.person === person);
				return (
					<section key={person}>
						<HelpHead name={theirs[0].from_name} busy={back.isPending} onBack={() => back.mutate({ round, person })} />
						{list(theirs)}
					</section>
				);
			})}
			{onVolunteer && (
				<Button variant="secondary" className="w-full" onClick={onVolunteer}>
					<HandHelping className="size-5" aria-hidden />
					Volunteer for others
				</Button>
			)}
			<Bar>
				<Button loading={save.isPending} variant={none ? "secondary" : "primary"} onClick={() => (none ? setAsking(true) : saveAll())}>
					{none ? "Nothing came" : missing ? `Save, ${missing} didn't come` : "Save"}
				</Button>
			</Bar>
			<Sheet
				open={asking}
				onOpenChange={setAsking}
				title="Nothing came?"
				description={`${plural(lines.length)} will be reported as missing`}
				footer={
					<>
						<Button variant="danger" onClick={() => setAsking(false)}>
							Cancel
						</Button>
						<Button loading={save.isPending} onClick={saveAll}>
							Yes, nothing came
						</Button>
					</>
				}
			/>
		</div>
	);
};

export const StaffArrivalPage = () => {
	const { roundId } = useParams({ strict: false });
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const arrival = data?.arrivals.find((a) => a.round === roundId);
	useShellHeader({ backTo: "/stock", backLabel: "My items", title: "Arrivals" });
	if (error && !data) return <ErrorState title="Couldn't load your list" onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	if (!arrival)
		return (
			<Empty title="Nothing to check here">
				<Link to="/stock" className="text-[15px] font-semibold underline underline-offset-4">Open My items</Link>
			</Empty>
		);
	return <ArrivalForm key={roundId} round={roundId} vendor={arrival.vendor} arrivesAt={arrival.arrives_at} lines={arrival.lines} onVolunteer={() => go({ to: "/stock/volunteer" })} onDone={() => go({ to: "/" })} />;
};
