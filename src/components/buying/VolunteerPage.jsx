import { useNavigate } from "@tanstack/react-router";
import { useMine, useVolunteer } from "../../queries/buying";
import { useT } from "../../i18n/language";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { Empty, H3, card, listRow } from "./parts";

// Only what still needs someone, people who are away first. Taking one moves its items to my list.
export const VolunteerPage = () => {
	const t = useT();
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const take = useVolunteer();
	useShellHeader({ backTo: "/stock", backLabel: t("myItems"), title: t("volunteerTitle"), iconOnly: true });
	if (error && !data) return <ErrorState title={t("couldntLoad")} message={t("checkConnection")} retryLabel={t("tryAgain")} onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	const open = data.help.flatMap(({ people, ...h }) => people.filter((p) => p.free).map((p) => ({ ...h, ...p, counting: h.state === "counting" })));
	const groups = [
		["offTodayTitle", open.filter((p) => p.off)],
		["someHaveNobody", open.filter((p) => p.gone && !p.off)],
		["workingToday", open.filter((p) => !p.off && !p.gone)],
	];
	const onTake = ({ round, id, counting }) =>
		take.mutate({ round, person: id }, { onSuccess: () => go({ to: counting ? "/stock/count/$roundId" : "/stock/arrival/$roundId", params: { roundId: round } }) });
	return (
		<div className="mx-auto max-w-xl">
			{!open.length && <Empty title={t("nobodyNeedsHelp")} />}
			{groups.map(
				([title, list]) =>
					list.length > 0 && (
						<section key={title} className="mb-5">
							<H3>{t(title)}</H3>
							<ul className={card}>
								{list.map((p) => {
									const what = t(p.counting ? "countSome" : "checkSome", { n: p.free, vendor: p.vendor });
									return (
										<li key={`${p.round} ${p.id}`} className={`flex min-h-16 items-center gap-3 px-4 py-2 ${listRow}`}>
											<span className="min-w-0 flex-1">
												<b className="block text-base font-semibold leading-[1.7]">{p.id ? p.name : t.label(p.name)}</b>
												<span className="block text-sm leading-[1.7] text-muted">{what}</span>
											</span>
											<button
												type="button"
												aria-label={`${t("volunteer")}: ${p.name}, ${what}`}
												disabled={take.isPending}
												onClick={() => onTake(p)}
												className={`press h-11 flex-none rounded-field px-4 text-[15px] font-semibold ${title === "workingToday" ? "bg-base-200" : "bg-primary text-primary-content"}`}>
												{t("volunteer")}
											</button>
										</li>
									);
								})}
							</ul>
						</section>
					),
			)}
		</div>
	);
};
