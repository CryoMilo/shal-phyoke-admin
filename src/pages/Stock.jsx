import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Siren } from "lucide-react";
import { useAddEmergency, useEmergency, useMine } from "../queries/buying";
import { Button } from "../components/ui/Button";
import { ErrorState } from "../components/ui/ErrorState";
import { SkeletonRows } from "../components/ui/Skeleton";
import { dayText } from "../components/buying/buyingLogic";
import { PickSheet } from "../components/buying/PickSheet";
import { Head, card, listRow } from "../components/buying/parts";
import { formatBangkokTime } from "../utils/dateUtils";

// Staff: what is counted next, and the button for something that ran out.
const Stock = () => {
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const emergency = useEmergency();
	const add = useAddEmergency();
	const [picking, setPicking] = useState(false);
	if (error && !data) return <ErrorState title="Couldn't load the counts" onRetry={refetch} />;
	if (!data) return <SkeletonRows count={4} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	const toEmergency = () => go({ to: "/stock/emergency" });
	const dueOf = (r) => (r.lines.every((l) => l.counted) ? "Counted. Tap to change" : r.count_by ? `Count ${dayText(r.count_by)}, before ${formatBangkokTime(r.count_by)}` : "Count now");

	return (
		<div className="mx-auto max-w-xl">
			<Head title="Coming up" />
			<ul className={`${card} mb-5`}>
				{data.rounds.map((r) => (
					<li key={r.id} className={listRow}>
						<Link to="/stock/count/$roundId" params={{ roundId: r.id }} className="press flex items-center gap-3 px-4 py-3">
							<span className="min-w-0 flex-1">
								<b className="block text-base font-semibold">{r.vendor}</b>
								<span className="text-sm text-muted">{dueOf(r)}</span>
							</span>
							<ChevronRight className="size-5 flex-none text-muted" aria-hidden />
						</Link>
					</li>
				))}
				{data.coming.map((c) => (
					<li key={c.vendor} className={`px-4 py-3 ${listRow}`}>
						<b className="block text-base font-semibold">{c.vendor}</b>
						<span className="text-sm text-muted">
							Count {dayText(c.count_on)}, before {c.count_by}
						</span>
					</li>
				))}
				{!data.rounds.length && !data.coming.length && <li className="px-4 py-6 text-center text-[15px] text-muted">No count coming up</li>}
			</ul>
			<Button className="w-full" onClick={() => (data.emergency ? toEmergency() : setPicking(true))}>
				<Siren className="size-5" aria-hidden />
				{data.emergency ? "Open emergency order" : "Something ran out"}
			</Button>
			<PickSheet
				choices={emergency.data?.choices ?? []}
				open={picking}
				onOpenChange={setPicking}
				busy={add.isPending}
				title="What ran out?"
				description="Everyone is asked to add theirs or pass"
				onPick={(ids, close) =>
					add.mutate(ids, {
						onSuccess: () => {
							close();
							toEmergency();
						},
					})
				}
			/>
		</div>
	);
};

export default Stock;
