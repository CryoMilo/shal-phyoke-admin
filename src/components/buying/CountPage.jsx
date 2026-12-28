import { useRef } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useGiveBack, useMine, useSaveCount } from "../../queries/buying";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { useT } from "../../i18n/language";
import { answered, buyKey, countDiff, wanted } from "./buyingLogic";
import { CountRow } from "./CountRow";
import { Bar, Empty, H3, Head, HelpHead, card } from "./parts";
import { useDraft } from "./useDraft";

// Shelf by shelf, then what I volunteered for, person by person. Also used by an admin counting for someone.
export const CountForm = ({ round, lines, onDone }) => {
	const t = useT();
	const rows = useRef({});
	const save = useSaveCount();
	const back = useGiveBack();
	const [typed, put, clear] = useDraft(`buy-count-${round}`);
	const valueOf = (l) => typed[l.item] ?? l.left_parts;
	const open = lines.filter((l) => !answered(l, valueOf(l)));
	const own = lines.filter((l) => !l.helping);
	const helping = lines.filter((l) => l.helping);

	const onSave = () => {
		if (open.length) return rows.current[open[0].item]?.scrollIntoView({ behavior: "smooth", block: "center" });
		const counts = countDiff(lines, typed);
		const done = () => {
			clear();
			onDone();
		};
		return counts.length ? save.mutate({ round, counts }, { onSuccess: done }) : done();
	};
	const list = (some) => (
		<ul className={card}>
			{some.map((l) => (
				<CountRow
					key={l.item}
					line={l}
					value={valueOf(l)}
					onChange={(v) => put(l.item, v)}
					buy={wanted(l, typed)}
					onBuy={(on) => put(buyKey(l), { on })}
					rowRef={(el) => (rows.current[l.item] = el)}
				/>
			))}
		</ul>
	);

	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title={t("whatIsLeft")} />
			{[...new Set(own.map((l) => l.place || "Other"))].map((place) => (
				<section key={place} className="mb-5">
					<H3>{t.label(place)}</H3>
					{list(own.filter((l) => (l.place || "Other") === place))}
				</section>
			))}
			{[...new Set(helping.map((l) => l.person))].map((person) => {
				const theirs = helping.filter((l) => l.person === person);
				return (
					<section key={person} className="mb-5">
						<HelpHead name={theirs[0].from_name} busy={back.isPending} onBack={theirs.some((l) => !l.counted) && (() => back.mutate({ round, person }))} />
						{list(theirs)}
					</section>
				);
			})}
			<Bar>
				<Button loading={save.isPending} onClick={onSave}>
					{open.length ? t("leftToCount", { n: open.length }) : t("save")}
				</Button>
			</Bar>
		</div>
	);
};

// One vendor's count: this person's items, and those they volunteered for (approved mockup: buying-simple-staff).
export const CountPage = () => {
	const t = useT();
	const { roundId } = useParams({ strict: false });
	const go = useNavigate();
	const { data, error, refetch } = useMine();
	const round = data?.rounds.find((r) => r.id === roundId);
	useShellHeader({ backTo: "/stock", backLabel: t("myItems"), title: round?.vendor ?? "", iconOnly: true });
	if (error && !data) return <ErrorState title={t("couldntLoad")} message={t("checkConnection")} retryLabel={t("tryAgain")} onRetry={refetch} />;
	if (!data) return <SkeletonRows count={8} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	if (!round)
		return (
			<Empty title={t("nothingToCount")}>
				<Link to="/stock" className="text-[15px] font-semibold underline underline-offset-4">{t("openMyItems")}</Link>
			</Empty>
		);
	return <CountForm key={round.id} round={round.id} lines={round.lines} onDone={() => go({ to: "/" })} />;
};
