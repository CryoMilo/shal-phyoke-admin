import { useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { useCloseRound, useOrderRound } from "../../queries/buying";
import { DESKTOP, useMediaQuery } from "../../hooks/useMediaQuery";
import { formatBaht } from "../../utils/money";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { ArrivalForm } from "./ArrivalPage";
import { CountForm } from "./CountPage";
import { EmergencyPage } from "./EmergencyPage";
import { Aside, BAR_ROOM, BottomBar, Plain, Rows, Soft, THREE, panel } from "./adminParts";
import { STEPS, amount, compareBill, costText, isDue, nextText, orderSections, pageText, personText, plural, priceFor, stepOf, stepTimes, stockText, toBuy, totalOf } from "./buyingLogic";
import { PriceInput } from "./fields";
import { Low, Tick } from "./parts";
import { CancelCount, CheckAct, EmergencyAct, HereAct, LowAct, OrderAct, PayAct, StartAct } from "./RoundActs";
import { STEP } from "./stepIcons";
import { useDraft } from "./useDraft";

const Steps = ({ round }) => {
	const n = STEPS.indexOf(stepOf(round));
	const times = stepTimes(round);
	return (
		<ol aria-label="Where this order is" className="grid grid-cols-5">
			{STEPS.map((step, i) => {
				const [label, Icon] = STEP[step];
				const done = i < n;
				const now = i === n;
				return (
					<li key={step} aria-current={now ? "step" : undefined} className="relative flex flex-col items-center text-center">
						{i > 0 && <span aria-hidden className={`absolute right-1/2 top-[19px] mr-6 h-0.5 w-[calc(100%-48px)] rounded-full ${i <= n ? "bg-primary" : "bg-base-300"}`} />}
						<span className={`grid size-10 place-items-center rounded-full ${now ? "bg-primary text-primary-content" : done ? "bg-primary/25 text-primary-content" : "bg-base-200 text-muted"}`}>
							{done ? <Check className="size-5" strokeWidth={2.5} aria-label="Done" /> : <Icon className="size-5" aria-hidden />}
						</span>
						<span className={`mt-2 whitespace-nowrap text-xs leading-tight @lg:text-[15px] ${now ? "font-semibold" : done ? "" : "text-muted"}`}>{round.emergency && !i ? "Ask" : label}</span>
						<span className="mt-0.5 min-h-4 text-[11px] tabular-nums text-muted @lg:text-[13px]">
							{times[i].startsWith("Today") ? (
								<>
									<span className="hidden @lg:inline">Today </span>
									{times[i].slice(6)}
								</>
							) : (
								times[i]
							)}
						</span>
					</li>
				);
			})}
		</ol>
	);
};

// Why it is on the list: who asked for it, and what is left. mark: the title does not say Low already.
const Why = ({ line, mark }) => (
	<span className="flex flex-wrap items-center gap-x-3 text-sm leading-relaxed text-muted">
		{line.buy_name && <span>{line.buy_name} says buy</span>}
		{line.added_name && <span>Added by {line.added_name}</span>}
		<span className="tabular-nums">{priceFor(line.price, line.buy_unit)}</span>
		{line.left_parts && (
			<span className="flex items-center gap-x-1.5">
				{line.low && mark && <Low />}
				{stockText(line).replace("keep ", "keep\u00a0")}
			</span>
		)}
	</span>
);

const step = "press grid size-11 place-items-center rounded-field bg-base-200 hover:bg-base-300";
// The amount has − and + beside it where there is room; on phones it opens them.
const OrderRow = ({ line, mark, tick, put }) => {
	const [edit, setEdit] = useState(false);
	const { my, qty, buy_unit, done, price } = line;
	const by = (n) => put({ qty: Math.min(999, Math.max(0, qty + n)) });
	const stepper = (place) => (
		<div className={`items-center gap-1 ${place}`}>
			<button type="button" aria-label={`Less ${my}`} onClick={() => by(-1)} className={step}>
				<Minus className="size-4" aria-hidden />
			</button>
			<span className="w-[84px] text-center text-base font-semibold tabular-nums">{amount(qty, buy_unit)}</span>
			<button type="button" aria-label={`More ${my}`} onClick={() => by(1)} className={step}>
				<Plus className="size-4" aria-hidden />
			</button>
		</div>
	);
	return (
		<li className="border-b border-base-200 last:border-0">
			<div className="flex min-h-[72px] items-center gap-3 py-2">
				{tick && (
					<button type="button" role="checkbox" aria-checked={done} aria-label={`Bought ${my}`} onClick={() => put({ done: !done })} className="press -ml-2 grid size-11 flex-none place-items-center">
						<Tick on={done} />
					</button>
				)}
				<div className={`min-w-0 flex-1 ${done ? "opacity-60" : ""}`}>
					<p className="text-[17px] font-semibold leading-[1.7]">{my}</p>
					<Why line={line} mark={mark} />
				</div>
				{stepper("hidden @lg:flex")}
				<span className="hidden w-20 flex-none text-right text-base font-semibold tabular-nums @lg:block">{costText(qty, price)}</span>
				<span className="flex-none text-right @lg:hidden">
					<Soft className="tabular-nums" aria-expanded={edit} aria-label={`Change amount of ${my}`} onClick={() => setEdit(!edit)}>
						{amount(qty, buy_unit)}
					</Soft>
					{Number(price) > 0 && <span className="mt-1 block text-[15px] font-semibold tabular-nums">{costText(qty, price)}</span>}
				</span>
			</div>
			{edit && stepper("flex justify-end pb-3 @lg:hidden")}
		</li>
	);
};

// Who has counted, and who volunteered. onCount: an admin counts it for them.
const People = ({ round, onCount }) => (
	<Rows title="Who counts" right={`${round.people.filter((p) => p.done).length} of ${round.people.length} counted`}>
		{round.people.map((p) => (
			<li key={p.id ?? "none"} className="flex min-h-[72px] items-center gap-3 border-b border-base-200 py-2 last:border-0">
				<span className="min-w-0 flex-1">
					<b className="block text-[17px] font-semibold">{p.id ? p.name : "Nobody's items"}</b>
					<span className="text-sm text-muted">{personText(p)}</span>
				</span>
				{p.done ? (
					<span className="flex items-center gap-2 text-[15px]">
						<Check className="size-5 text-success-content" aria-hidden />
						Counted
					</span>
				) : (
					<Soft aria-label={`Count ${p.name}'s items`} onClick={() => onCount(p)}>
						Count it
					</Soft>
				)}
			</li>
		))}
	</Rows>
);

// The middle and right columns. act: what to do now. inSheet: the button that opens it when there is no third column.
const Page = ({ title, sub, late, right, steps, act, actFirst, inSheet, sheet, setSheet, children }) => {
	const three = useMediaQuery(THREE);
	const hidden = !three && inSheet;
	const inside = "border-t border-base-200 px-4 py-5 @lg:px-7";
	return (
		<>
			<article className={`${panel} @container min-w-0`}>
				<header className="px-4 pb-6 pt-5 @lg:px-7 @lg:pt-7">
					<div className="flex items-start justify-between gap-4">
						<div className="min-w-0">
							<h2 className="text-2xl font-semibold leading-tight">{title}</h2>
							<p className={`mt-1 whitespace-pre-line text-[15px] ${late ? "font-semibold text-error" : "text-muted"}`}>{sub}</p>
						</div>
						<span className="flex-none pt-1 text-[15px] tabular-nums text-muted">{right}</span>
					</div>
					{steps && <div className="mt-6">{steps}</div>}
				</header>
				{!three && !hidden && actFirst && <div className={inside}>{act}</div>}
				{children && <div className={`space-y-7 ${inside}`}>{children}</div>}
				{!three && !hidden && !actFirst && <div className={inside}>{act}</div>}
			</article>
			{three && <Aside aria-label="What to do now">{act}</Aside>}
			{hidden && (
				<>
					<BottomBar>
						<Button disabled={inSheet.disabled} onClick={() => setSheet(true)}>
							{inSheet.label}
						</Button>
					</BottomBar>
					<Sheet open={sheet} onOpenChange={setSheet} title={title}>
						<div className="pb-5">{act}</div>
					</Sheet>
				</>
			)}
		</>
	);
};

// A count or a check the admin does alone takes the panel's place too.
const Work = ({ text, onBack, children }) => (
	<div className="buy-work min-w-0 xl:col-span-2">
		{onBack && (
			<p className="mb-3 px-1 text-[15px] text-muted">
				{text}{" "}
				<button type="button" onClick={onBack} className="press -my-3 py-3 underline underline-offset-4">
					Go back
				</button>
			</p>
		)}
		{children}
	</div>
);

// One line of the bill. typed: a price corrected here, or undefined.
const BillRow = ({ line, typed, onPrice }) => {
	const { my, price, buy_unit, came_qty: came, order_qty: ordered } = line;
	const now = typed ?? (price == null ? "" : String(Number(price)));
	const marked = Number(now) > 0 && Number(now) !== Number(price);
	return (
		<li className="flex min-h-[72px] flex-wrap items-center gap-x-4 gap-y-1 border-b border-base-200 py-2 last:border-0 @lg:flex-nowrap">
			<div className="min-w-0 flex-[1_1_100%] @lg:flex-1">
				<p className="text-[17px] font-semibold leading-[1.7]">{my}</p>
				<p className="text-sm tabular-nums text-muted">
					{came < ordered ? `${came} of ${amount(ordered, buy_unit)} came` : amount(came, buy_unit)}
					{marked && price != null && `, was ${formatBaht(price)}`}
				</p>
			</div>
			{came > 0 && (
				<>
					<span className="tabular-nums text-muted">{came} ×</span>
					<PriceInput label={`Price of ${my}`} value={now} marked={marked} onChange={onPrice} />
					<span className="ml-auto w-20 text-right text-base font-semibold tabular-nums @lg:ml-0">{costText(came, now)}</span>
				</>
			)}
		</li>
	);
};

// What came at the saved prices, against what was paid. Correcting the price that changed closes the gap.
const Pay = ({ round, lines, page }) => {
	const three = useMediaQuery(THREE);
	const [got, put, clear] = useDraft(`buy-pay-${round.id}`);
	const typed = got.paid?.typed ?? "";
	const came = lines.filter((l) => l.came_qty > 0).map((l) => ({ ...l, qty: l.came_qty, was: l.price, price: got[l.item]?.price ?? l.price }));
	const changed = came.filter((l) => Number(l.price) > 0 && Number(l.price) !== Number(l.was));
	const sum = totalOf(came);
	const bill = compareBill(typed, sum, changed.length);
	const act = (footer) => (
		<PayAct round={round} typed={typed} setTyped={(v) => put("paid", { typed: v })} total={sum.total} bill={bill} prices={changed.length ? Object.fromEntries(changed.map((l) => [l.item, l.price])) : undefined} onPaid={clear} footer={footer} />
	);
	return (
		<>
			<Page
				{...page}
				right={plural(lines.length)}
				actFirst
				act={act((save) =>
					three ? (
						<div className="mt-5">{save}</div>
					) : (
						<BottomBar inside>
							<div className="flex items-center justify-between gap-4">
								<b className="text-[17px] font-semibold tabular-nums">{bill.short}</b>
								<span className="w-36">{save}</span>
							</div>
						</BottomBar>
					),
				)}>
				<Rows title="What came" sub="Compare with the bill. Change a price here if it's different.">
					{lines.map((l) => (
						<BillRow key={l.item} line={l} typed={got[l.item]?.price} onPrice={(price) => put(l.item, { price })} />
					))}
				</Rows>
			</Page>
			{!three && <div className={BAR_ROOM} />}
		</>
	);
};

// One open order. checker: whose turn it would be to check it.
export const Round = ({ round, checker }) => {
	const [got, put, clear] = useDraft(`buy-order-${round.id}`);
	const [sheet, setSheet] = useState(false);
	const [person, setPerson] = useState(null); // whose items the admin is counting
	const [checking, setChecking] = useState(false);
	const desktop = useMediaQuery(DESKTOP);
	const three = useMediaQuery(THREE);
	const order = useOrderRound();
	const close = useCloseRound();
	const at = stepOf(round);
	const page = { title: round.vendor, sub: pageText(round), late: isDue(round), steps: <Steps round={round} />, sheet, setSheet };

	if (at === "count") {
		if (round.emergency) return <Work><EmergencyPage home={desktop ? null : "/buying"} /></Work>;
		const theirs = person ? round.lines.filter((l) => l.person === person.id && !l.counted) : [];
		if (theirs.length)
			return (
				<Work text={person.id ? `${person.name}'s items.` : "Nobody's items."} onBack={() => setPerson(null)}>
					<CountForm round={round.id} lines={theirs.map((l) => ({ ...l, buy: Boolean(l.buy_name) }))} onDone={() => setPerson(null)} />
				</Work>
			);
		return (
			<Page {...page} right={plural(round.lines.length)} act={<><LowAct round={round} /><CancelCount round={round} /></>}>
				<People round={round} onCount={setPerson} />
			</Page>
		);
	}

	if (at === "order") {
		const own = !round.by_message;
		const list = toBuy(round).map((l) => ({ ...l, qty: got[l.item]?.qty ?? l.need, done: Boolean(got[l.item]?.done) }));
		const done = list.filter((l) => l.done).length;
		const about = totalOf(list).total;
		const onOrder = (arrives) =>
			order.mutate(
				{ round: round.id, arrives, lines: list.map((l) => ({ item: l.item, qty: l.qty, bought: own ? l.done : l.qty > 0 })) },
				{
					onSuccess: () => {
						clear();
						setSheet(false);
					},
				},
			);
		return (
			<Page
				{...page}
				right={`${plural(list.length)}${!three && about > 0 ? `, about ${formatBaht(about)}` : ""}`}
				actFirst
				inSheet={list.length > 0 && { label: own ? `Ordered ${done} of ${list.length}` : "See message", disabled: own && !done }}
				act={<OrderAct round={round} list={list} onOrder={onOrder} ordering={order.isPending} onClose={() => close.mutate(round.id)} closing={close.isPending} />}>
				{list.length > 0 &&
					orderSections(round, list).map(([title, rows]) => (
						<Rows key={title} title={title} right={rows.length}>
							{rows.map((l) => (
								<OrderRow key={l.item} line={l} mark={!title.startsWith("Low")} tick={own} put={(x) => put(l.item, x)} />
							))}
						</Rows>
					))}
			</Page>
		);
	}

	const lines = round.lines.filter((l) => l.order_qty > 0);
	const open = lines.filter((l) => l.came_qty == null).map((l) => ({ item: l.item, my: l.my, unit: l.buy_unit, ordered: l.order_qty, person: l.person, from_name: l.from_name }));
	if (at === "check" && checking && open.length)
		return (
			<Work text={`${round.vendor}, checked by you.`} onBack={() => setChecking(false)}>
				<ArrivalForm round={round.id} lines={open} onDone={() => setChecking(false)} />
			</Work>
		);
	if (at === "pay") return <Pay round={round} lines={lines} page={page} />;
	return (
		<Page
			{...page}
			right={plural(lines.length)}
			actFirst
			act={at === "way" ? <HereAct round={round} checker={checker} /> : <CheckAct round={round} onCheck={() => setChecking(true)} />}>
			<Rows title="Ordered" right={lines.length}>
				{lines.map((l) => (
					<Plain key={l.item} name={l.my} right={l.came_qty != null && l.came_qty < l.order_qty ? `${l.came_qty} of ${amount(l.order_qty, l.buy_unit)}` : amount(l.order_qty, l.buy_unit)} />
				))}
			</Rows>
		</Page>
	);
};

// Nothing open: what gets counted, or what can be bought in an emergency. nameOf: { employee id: name }.
export const Idle = ({ vendor, items, nameOf }) => {
	const nobody = items.filter((i) => !nameOf[i.employee_id]).length;
	return (
		<Page
			title={vendor.name}
			sub={vendor.emergency ? "Lotus, Grab or any app" : nextText(vendor)}
			right={plural(items.length)}
			actFirst
			act={vendor.emergency ? <EmergencyAct /> : <StartAct vendor={vendor} nobody={nobody} disabled={!items.length} />}>
			{items.length > 0 && (
				<Rows title={vendor.emergency ? "Can be bought this way" : "What gets counted"} right={items.length}>
					{items.map((i) => (
						<Plain key={i.id} name={i.name_my} right={nameOf[i.employee_id] ?? "Nobody"} />
					))}
				</Rows>
			)}
		</Page>
	);
};
