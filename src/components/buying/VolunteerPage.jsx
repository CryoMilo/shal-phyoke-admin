import { useNavigate } from "@tanstack/react-router";
import { Check, HandHelping } from "lucide-react";
import { useMine, useVolunteer } from "../../queries/buying";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { names, personText, whenText } from "./buyingLogic";
import { Empty, H3, Head, card, listRow } from "./parts";

// Everyone else's counts and arrival checks; taking one moves its items to my list (approved mockup, 2026-12-29).
export const VolunteerPage = () => {
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const take = useVolunteer();
	useShellHeader({ backTo: "/stock", backLabel: "My items", title: "Volunteer" });
	if (error && !data) return <ErrorState title="Couldn't load this page" onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	const lists = data.help.filter((h) => h.people.length);
	return (
		<div className="mx-auto max-w-xl">
			<Head title="Volunteer" sub="Their items move to your list" />
			{!lists.length && <Empty title="Nobody needs help now" />}
			{lists.map(({ round, state, vendor, arrives_at, people }) => {
				const counting = state === "counting";
				const [word, doing, did] = counting ? ["count", "counting", "Counted"] : ["check", "checking", "Checked"];
				const onTake = (p) =>
					take.mutate({ round, person: p.id }, { onSuccess: () => go({ to: counting ? "/stock/count/$roundId" : "/stock/arrival/$roundId", params: { roundId: round } }) });
				return (
					<section key={round} className="mb-5">
						<H3>{counting ? `Counting for ${vendor}` : `Checking ${vendor}, ${whenText(arrives_at)}`}</H3>
						<ul className={card}>
							{people.map((p) => (
								<li key={p.id ?? "none"} className={`flex min-h-16 items-center gap-3 px-4 py-2 ${listRow}`}>
									<span className="min-w-0 flex-1">
										<b className="block text-base font-semibold">{p.name}</b>
										<span className="block text-sm text-muted">
											{p.free ? personText(p, word) : p.open ? `${p.mine ? "You are" : `${names(p.helpers)} ${p.helpers.length > 1 ? "are" : "is"}`} ${doing} these` : did}
										</span>
									</span>
									{p.free ? (
										<button
											type="button"
											aria-label={`Volunteer for ${p.name}, ${vendor}`}
											disabled={take.isPending}
											onClick={() => onTake(p)}
											className="press flex h-11 flex-none items-center gap-2 rounded-field bg-primary px-3 text-[15px] font-semibold text-primary-content">
											<HandHelping className="size-5" aria-hidden />
											Volunteer
										</button>
									) : (
										<Check className="size-6 flex-none text-success" aria-label={p.open ? "Taken" : did} />
									)}
								</li>
							))}
						</ul>
					</section>
				);
			})}
		</div>
	);
};
