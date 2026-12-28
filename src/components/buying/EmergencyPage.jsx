import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useAddEmergency, useEmergency, useEmergencyQty, usePassEmergency } from "../../queries/buying";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { PickSheet } from "./PickSheet";
import { Bar, Empty, H3, Head, TickRow, card, listRow } from "./parts";

const answerText = (p) => (p.answer === "added" ? "Added" : p.by_name === p.name ? "Passed" : `Passed by ${p.by_name}`);

// One phone is enough: add anyone's items, or pass for them. home: where Done goes.
export const EmergencyPage = ({ home }) => {
	const go = useNavigate();
	const { data, error, refetch } = useEmergency();
	const [adding, setAdding] = useState(false);
	const add = useAddEmergency();
	const pass = usePassEmergency();
	const qty = useEmergencyQty();
	if (error && !data) return <ErrorState title="Couldn't load the emergency order" onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	if (!data.id)
		return (
			<Empty title="No emergency order is open">
				<Button variant="secondary" onClick={() => go({ to: home })}>
					Go back
				</Button>
			</Empty>
		);
	const { items, people, me } = data;
	const left = people.filter((p) => !p.answer);
	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title="Emergency order" sub={left.length ? "Add what is needed, or pass" : "Everyone answered"} right={`${people.length - left.length} of ${people.length}`} />
			<section className="mb-5">
				<H3>To buy</H3>
				<ul className={card}>
					{items.map((i) => (
						<TickRow key={i.item} tick={false} name={i.my} sub={`Added by ${i.added_name}`} qty={i.qty} unit={i.unit} onQty={(q) => qty.mutate({ item: i.item, qty: q })} />
					))}
				</ul>
				<Button variant="secondary" className="mt-3 w-full" onClick={() => setAdding(true)}>
					<Plus className="size-5" aria-hidden />
					Add item
				</Button>
			</section>
			<section>
				<H3>Staff</H3>
				<ul className={card}>
					{people.map((p) => (
						<li key={p.id} className={`flex min-h-14 items-center justify-between gap-3 px-4 py-1.5 ${listRow}`}>
							<b className="text-base font-semibold">
								{p.name}
								{p.id === me && <span className="font-normal text-muted"> (you)</span>}
							</b>
							{p.answer ? (
								<span className="text-[15px] text-muted">{answerText(p)}</span>
							) : (
								<button
									type="button"
									aria-label={`Pass for ${p.name}`}
									disabled={pass.isPending}
									onClick={() => pass.mutate([p.id])}
									className="press h-11 flex-none rounded-field bg-base-200 px-5 text-[15px] font-semibold">
									Pass
								</button>
							)}
						</li>
					))}
				</ul>
			</section>
			<Bar>
				{left.length ? (
					<Button loading={pass.isPending} onClick={() => pass.mutate(left.map((p) => p.id))}>
						Pass for {left.length === 1 ? left[0].name : `all ${left.length} left`}
					</Button>
				) : (
					<Button onClick={() => go({ to: home })}>Done</Button>
				)}
			</Bar>
			<PickSheet
				choices={data.choices}
				open={adding}
				onOpenChange={setAdding}
				busy={add.isPending}
				title="Add item"
				description="Adding someone's item answers for them"
				onPick={(ids, close) => add.mutate(ids, { onSuccess: close })}
			/>
		</div>
	);
};

export const StaffEmergencyPage = () => {
	useShellHeader({ backTo: "/stock", backLabel: "My items", title: "Emergency" });
	return <EmergencyPage home="/stock" />;
};
