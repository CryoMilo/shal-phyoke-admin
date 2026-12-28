import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { HandHelping, Siren } from "lucide-react";
import { useAddEmergency, useEmergency, useMine } from "../queries/buying";
import { Button } from "../components/ui/Button";
import { ErrorState } from "../components/ui/ErrorState";
import { Sheet } from "../components/ui/Sheet";
import { SkeletonRows } from "../components/ui/Skeleton";
import { dayText, lastText, plural } from "../components/buying/buyingLogic";
import { PickSheet } from "../components/buying/PickSheet";
import { Head, card, listRow } from "../components/buying/parts";
import { formatBangkokTime } from "../utils/dateUtils";

// When this vendor is counted; once my part is saved, the way back in to change it.
const When = ({ round, coming }) => {
	if (round?.lines.every((l) => l.counted))
		return (
			<Link to="/stock/count/$roundId" params={{ roundId: round.id }} className="-my-3 py-3 text-sm text-muted underline underline-offset-4">
				Counted, change it
			</Link>
		);
	const text = round ? (round.count_by ? `Count ${dayText(round.count_by)}, before ${formatBangkokTime(round.count_by)}` : "Count now") : coming && `Count ${dayText(coming.count_on)}, before ${coming.count_by}`;
	return text ? <span className="text-sm text-muted">{text}</span> : null;
};

// My items (approved mockup, 2026-12-29): what this person counts, and where something that ran out is reported.
const Stock = () => {
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const emergency = useEmergency();
	const add = useAddEmergency();
	const [picking, setPicking] = useState(false);
	const [out, setOut] = useState(null);
	if (error && !data) return <ErrorState title="Couldn't load your items" onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	const { items, rounds, coming } = data;
	const toEmergency = () => go({ to: "/stock/emergency" });
	const order = (ids, close) =>
		add.mutate(ids, {
			onSuccess: () => {
				close();
				toEmergency();
			},
		});

	return (
		<div className="mx-auto max-w-xl">
			<Head title="My items" sub={items.length ? "You count these before each order" : "No items are yours yet"} right={items.length ? plural(items.length) : ""} />
			{[...new Set([...items, ...rounds].map((x) => x.vendor))].map((vendor) => {
				const list = items.filter((i) => i.vendor === vendor);
				return (
					<section key={vendor} className="mb-5">
						<div className="mx-1 mb-2 flex items-baseline justify-between gap-3">
							<h3 className="text-[15px] font-semibold">{vendor ?? "No vendor"}</h3>
							<When round={rounds.find((r) => r.vendor === vendor)} coming={coming.find((c) => c.vendor === vendor)} />
						</div>
						{list.length > 0 && (
							<ul className={card}>
								{list.map((i) => (
									<li key={i.item} className={`flex min-h-16 items-center gap-3 px-4 py-2 ${listRow}`}>
										<span className="min-w-0 flex-1">
											<b className="block text-base font-semibold leading-[1.7]">{i.my}</b>
											<span className="block text-sm text-muted">{lastText(i)}</span>
										</span>
										{i.emergency && (
											<button
												type="button"
												aria-label={`${i.my} ran out`}
												onClick={() => setOut(i)}
												className="press flex h-11 flex-none items-center gap-2 rounded-field bg-error/10 px-3 text-[15px] font-semibold">
												<Siren className="size-5 text-error" aria-hidden />
												Ran out
											</button>
										)}
									</li>
								))}
							</ul>
						)}
					</section>
				);
			})}
			<Button variant="secondary" className="mb-3 w-full" onClick={() => go({ to: "/stock/volunteer" })}>
				<HandHelping className="size-5" aria-hidden />
				Volunteer for others
			</Button>
			<Button variant="secondary" className="w-full" onClick={() => (data.emergency ? toEmergency() : setPicking(true))}>
				<Siren className="size-5" aria-hidden />
				{data.emergency ? "Open emergency order" : "Something else ran out"}
			</Button>
			<Sheet
				open={Boolean(out)}
				onOpenChange={(o) => !o && setOut(null)}
				title={out ? `${out.my} ran out?` : ""}
				description={data.emergency ? "Goes into the open emergency order" : "Starts an emergency order. Everyone is asked to add theirs or pass"}
				footer={
					<>
						<Button variant="danger" onClick={() => setOut(null)}>
							Cancel
						</Button>
						<Button loading={add.isPending} onClick={() => order([out.item], () => setOut(null))}>
							{data.emergency ? "Add to order" : "Start order"}
						</Button>
					</>
				}
			/>
			<PickSheet
				choices={emergency.data?.choices ?? []}
				open={picking}
				onOpenChange={setPicking}
				busy={add.isPending}
				title="What ran out?"
				description="Everyone is asked to add theirs or pass"
				onPick={order}
			/>
		</div>
	);
};

export default Stock;
