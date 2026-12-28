import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useGiveBack, useMine, useSaveArrival } from "../../queries/buying";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Sheet } from "../ui/Sheet";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { useT } from "../../i18n/language";
import { arrivalLines } from "./buyingLogic";
import { Bar, Empty, Head, HelpHead, Quiet, StaffRow, card } from "./parts";
import { useDraft } from "./useDraft";

// lines: [{ item, my, unit, ordered, helping, person, from_name }]. Also used by an admin checking it alone.
export const ArrivalForm = ({ round, lines, onDone }) => {
	const t = useT();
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
				const row = ticks[l.item];
				const qty = row?.qty ?? l.ordered;
				return (
					<StaffRow
						key={l.item}
						name={l.my}
						qty={qty}
						unit={l.unit}
						sub={qty !== l.ordered ? t("ordered", { n: l.ordered }) : ""}
						done={Boolean(row?.done)}
						onTick={() => put(l.item, { done: !row?.done })}
						onQty={(q) => put(l.item, { qty: q })}
					/>
				);
			})}
		</ul>
	);

	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={t("tickWhatCame")} />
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
			{none && <Quiet onClick={() => setAsking(true)}>{t("nothingCame")}</Quiet>}
			<Bar>
				<Button loading={save.isPending} disabled={none} onClick={saveAll}>
					{none || !missing ? t("save") : t("saveMissing", { n: missing })}
				</Button>
			</Bar>
			<Sheet
				open={asking}
				onOpenChange={setAsking}
				title={t("nothingCameSure")}
				description={t("reportMissing", { n: lines.length })}
				footer={
					<>
						<Button variant="danger" onClick={() => setAsking(false)}>
							{t("cancel")}
						</Button>
						<Button loading={save.isPending} onClick={saveAll}>
							{t("yesNothing")}
						</Button>
					</>
				}
			/>
		</div>
	);
};

export const StaffArrivalPage = () => {
	const t = useT();
	const { roundId } = useParams({ strict: false });
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const arrival = data?.arrivals.find((a) => a.round === roundId);
	useShellHeader({ backTo: "/stock", backLabel: t("myItems"), title: arrival?.vendor ?? "", iconOnly: true });
	if (error && !data) return <ErrorState title={t("couldntLoad")} message={t("checkConnection")} retryLabel={t("tryAgain")} onRetry={refetch} />;
	if (!data) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	if (!arrival)
		return (
			<Empty title={t("nothingToCheck")}>
				<Link to="/stock" className="text-[15px] font-semibold underline underline-offset-4">{t("openMyItems")}</Link>
			</Empty>
		);
	return <ArrivalForm key={roundId} round={roundId} lines={arrival.lines} onDone={() => go({ to: "/" })} />;
};
