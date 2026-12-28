import { useRef } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMine, useSaveCount } from "../../queries/buying";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { useShellHeader } from "../shell/useShellHeader";
import { answered, countDiff, dueText } from "./buyingLogic";
import { CountRow } from "./CountRow";
import { Bar, Empty, H3, Head, card } from "./parts";
import { useDraft } from "./useDraft";

const Form = ({ round }) => {
	const rows = useRef({});
	const go = useNavigate();
	const save = useSaveCount();
	const [typed, put, clear] = useDraft(`buy-count-${round.id}`);
	const valueOf = (l) => typed[l.item] ?? l.left_parts;
	const { lines } = round;
	const open = lines.filter((l) => !answered(l, valueOf(l)));
	// Shelf by shelf, then what came from someone else.
	const titleOf = (l) => (l.from_name ? `From ${l.from_name}${l.from_reason === "off" ? ", off today" : ""}` : l.place || "Other");
	const own = lines.filter((l) => !l.from_name);
	const groups = [...new Set([...own, ...lines.filter((l) => l.from_name)].map(titleOf))];

	const onSave = () => {
		if (open.length) return rows.current[open[0].item]?.scrollIntoView({ behavior: "smooth", block: "center" });
		const counts = countDiff(lines, typed);
		const done = () => {
			clear();
			go({ to: "/" });
		};
		return counts.length ? save.mutate({ round: round.id, counts }, { onSuccess: done }) : done();
	};

	return (
		<div className="mx-auto max-w-xl pb-24">
			<Head title="What is left?" sub={`For ${round.vendor}, ${dueText(round.count_by)}`} right={`${lines.length - open.length} of ${lines.length}`} />
			{groups.map((title) => (
				<section key={title} className="mb-5">
					<H3>{title}</H3>
					<ul className={card}>
						{lines
							.filter((l) => titleOf(l) === title)
							.map((l) => (
								<CountRow key={l.item} line={l} value={valueOf(l)} onChange={(v) => put(l.item, v)} rowRef={(el) => (rows.current[l.item] = el)} />
							))}
					</ul>
				</section>
			))}
			<Bar>
				<Button loading={save.isPending} onClick={onSave}>
					{open.length ? `Next: ${open[0].my}` : "Save"}
				</Button>
			</Bar>
		</div>
	);
};

// One vendor's count: only this person's items (approved mockup, 2026-12-29).
export const CountPage = () => {
	const { roundId } = useParams({ strict: false });
	const { data, error, refetch } = useMine();
	const round = data?.rounds.find((r) => r.id === roundId);
	useShellHeader({ backTo: "/stock", backLabel: "Stock", title: round?.vendor ?? "Count" });
	if (error && !data) return <ErrorState title="Couldn't load your list" onRetry={refetch} />;
	if (!data) return <SkeletonRows count={8} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	if (!round)
		return (
			<Empty title="Nothing to count here">
				<Link to="/stock" className="text-[15px] font-semibold underline underline-offset-4">Open Stock</Link>
			</Empty>
		);
	return <Form key={round.id} round={round} />;
};
