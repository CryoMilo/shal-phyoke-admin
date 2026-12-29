import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useAddEmergency, useEmergency, useMine } from "../queries/buying";
import { useT } from "../i18n/language";
import { ErrorState } from "../components/ui/ErrorState";
import { SkeletonRows } from "../components/ui/Skeleton";
import { arrivesText, lastText, staffTasks } from "../components/buying/buyingLogic";
import { PickSheet } from "../components/buying/PickSheet";
import { TaskList } from "../components/buying/TaskCards";
import { H3, Quiet, card, listRow } from "../components/buying/parts";

// My items (approved mockup: buying-simple-staff): what to do now, then what this person counts.
const Stock = () => {
	const t = useT();
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const emergency = useEmergency();
	const add = useAddEmergency();
	const [picking, setPicking] = useState(false);
	if (error && !data) return <ErrorState title={t("couldntLoad")} message={t("checkConnection")} retryLabel={t("tryAgain")} onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	const { items, rounds } = data;
	const tasks = staffTasks(data, t);
	const toEmergency = () => go({ to: "/stock/emergency" });
	// Saved, but not ordered yet: the way back in to change it.
	const counted = rounds.filter((r) => r.lines.every((l) => l.counted));

	return (
		<div className="mx-auto max-w-xl">
			{tasks.length > 0 && (
				<section className="mb-6">
					<H3>{t("toDo")}</H3>
					<TaskList tasks={tasks} />
				</section>
			)}
			{data.on_way.length > 0 && (
				<section className="mb-6">
					<H3>{t("comingDeliveries")}</H3>
					<TaskList tasks={data.on_way.map((r) => ({ kind: "arrival", title: r.vendor, sub: t("arrivesWith", { when: arrivesText(r, t), n: r.lines.length }), to: `/stock/coming/${r.round}` }))} />
				</section>
			)}
			<div className="mx-1 mb-3 flex items-center justify-between gap-3">
				<h2 className="text-lg font-semibold leading-[1.7]">{t("myItems")}</h2>
				<button type="button" onClick={() => setPicking(true)} className="press h-11 flex-none rounded-field bg-base-300 px-3 text-[15px] font-semibold">
					{t("ranOut")}
				</button>
			</div>
			{!items.length && <p className="mx-1 mb-5 text-[15px] leading-[1.7] text-muted">{t("noItems")}</p>}
			{[...new Set([...items, ...counted].map((x) => x.vendor))].map((vendor) => {
				const list = items.filter((i) => i.vendor === vendor);
				const done = counted.find((r) => r.vendor === vendor);
				return (
					<section key={vendor} className="mb-5">
						<div className="flex items-baseline justify-between gap-3">
							<H3>{vendor ?? t.label("Other")}</H3>
							{done ? (
								<Link to="/stock/count/$roundId" params={{ roundId: done.id }} className="-my-3 mr-1 py-3 text-sm text-muted underline underline-offset-4">
									{t("countedChange")}
								</Link>
							) : (
								<span className="mr-1 text-sm text-muted">{t("lastCount")}</span>
							)}
						</div>
						{list.length > 0 && (
							<ul className={card}>
								{list.map((i) => (
									<li key={i.item} className={`flex min-h-12 items-center justify-between gap-3 px-4 py-1.5 ${listRow}`}>
										<b className="min-w-0 text-base font-semibold leading-[1.7]">{i.my}</b>
										<span className="flex-none text-[15px] text-muted">{lastText(i, t)}</span>
									</li>
								))}
							</ul>
						)}
					</section>
				);
			})}
			{data.emergency && !data.emergency.open && <Quiet onClick={toEmergency}>{t("openEmergency")}</Quiet>}
			<Quiet onClick={() => go({ to: "/stock/volunteer" })}>{t("volunteerForOthers")}</Quiet>
			<PickSheet
				choices={emergency.data?.choices ?? []}
				mine={items.map((i) => i.item)}
				open={picking}
				onOpenChange={setPicking}
				busy={add.isPending}
				title={t("whatRanOut")}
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
