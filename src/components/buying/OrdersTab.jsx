import { useState } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { CalendarClock, Siren } from "lucide-react";
import { DESKTOP, useMediaQuery } from "../../hooks/useMediaQuery";
import { Button } from "../ui/Button";
import { useShellHeader } from "../shell/useShellHeader";
import { GRID, NavRow, navList } from "./adminParts";
import { isDue, listText, nextText, plural, stepOf } from "./buyingLogic";
import { Empty } from "./parts";
import { Idle, Round } from "./RoundPage";
import { STEP } from "./stepIcons";
import { useTop } from "./useTop";

const VERB = { order: "Order", way: "It's here", pay: "Pay" };
const GROUPS = ["Needs you", "Waiting for staff", "On the way", "Next time"];
const groupOf = (r) => {
	const step = stepOf(r);
	if (step === "count" || (step === "check" && r.checker)) return "Waiting for staff";
	return step === "way" && !isDue(r) ? "On the way" : "Needs you";
};

const List = ({ rows, current, onOpen }) => (
	<nav aria-label="Orders" className="space-y-6 lg:sticky lg:top-6">
		{GROUPS.map((title) => {
			const some = rows.filter((r) => r.group === title);
			if (!some.length) return null;
			return (
				<section key={title}>
					<h2 className="mb-2 px-1 text-[15px] font-semibold lg:px-3">{title}</h2>
					<ul className={navList}>
						{some.map(({ id, name, sub, late, act, ...rest }) => {
							const StepIcon = rest.Icon;
							return (
								<NavRow
									key={id}
									on={id === current}
									title={name}
									sub={sub}
									late={late}
									onClick={() => onOpen(id)}
									icon={
										<span className={`grid size-10 flex-none place-items-center rounded-field ${title === "Needs you" ? "bg-primary text-primary-content" : "bg-base-300/70"}`}>
											<StepIcon className="size-5" aria-hidden />
										</span>
									}
									right={act && <span className="flex-none text-[15px] font-semibold lg:hidden">{act}</span>}
								/>
							);
						})}
					</ul>
				</section>
			);
		})}
	</nav>
);

// /buying, and /buying/$id for one order or one vendor. On computers both are open side by side.
export const OrdersTab = ({ board, items, vendors, people }) => {
	const { id } = useParams({ strict: false });
	const go = useNavigate();
	const desktop = useMediaQuery(DESKTOP);
	const [seen, setSeen] = useState(null); // the order last shown: paid or closed, its vendor stays open
	useTop(id);
	useShellHeader(id ? { backTo: "/buying", backLabel: "Procurement", title: "" } : null);

	const nameOf = Object.fromEntries(people.map((p) => [p.id, p.name]));
	const itemsOf = (v) => items.filter((i) => (v.emergency ? i.emergency : i.vendor_id === v.id));
	const busy = new Set(board.rounds.map((r) => r.vendor_id));
	const all = [...board.vendors, ...vendors.filter((v) => v.emergency)];
	// A count only opens by itself once every item of the vendor has a person.
	const idleText = (v) => {
		if (v.emergency) return "Lotus, Grab or any app";
		const nobody = itemsOf(v).filter((i) => !nameOf[i.employee_id]).length;
		return nobody ? `${plural(nobody)} ${nobody === 1 ? "needs someone to count it" : "need someone to count them"}` : nextText(v);
	};
	const rows = [
		...board.rounds.map((r) => {
			const group = groupOf(r);
			return { id: r.id, name: r.vendor, sub: listText(r), late: isDue(r), group, act: group === "Needs you" ? (VERB[stepOf(r)] ?? "Check") : "", Icon: r.emergency ? Siren : STEP[stepOf(r)][1] };
		}),
		...all.filter((v) => !busy.has(v.id)).map((v) => ({ id: v.id, name: v.name, sub: idleText(v), group: "Next time", Icon: v.emergency ? Siren : CalendarClock })),
	];
	const first = GROUPS.map((g) => rows.find((r) => r.group === g)).find(Boolean)?.id;
	const wanted = id ?? (desktop ? (seen?.id ?? first) : null);
	const direct = board.rounds.find((r) => r.id === wanted);
	if (direct && seen?.id !== direct.id) setSeen({ id: direct.id, vendor: direct.vendor_id });
	const vendorId = !direct && seen?.id === wanted ? seen.vendor : wanted;
	const round = direct ?? board.rounds.find((r) => r.vendor_id === vendorId);
	const vendor = !round && all.find((v) => v.id === vendorId);

	return (
		<div className={GRID}>
			{(desktop || !id) && <List rows={rows} current={round?.id ?? vendor?.id} onOpen={(x) => go({ to: "/buying/$id", params: { id: x } })} />}
			{round ? (
				<Round key={round.id} round={round} checker={board.next_checker} />
			) : vendor ? (
				<Idle key={vendor.id} vendor={vendor} items={itemsOf(vendor)} nameOf={nameOf} />
			) : (
				id && (
					<div className="xl:col-span-2">
						<Empty title="This order is finished">
							<Button variant="secondary" onClick={() => go({ to: "/buying" })}>
								Go back
							</Button>
						</Empty>
					</div>
				)
			)}
		</div>
	);
};
