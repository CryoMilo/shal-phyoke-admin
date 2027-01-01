import { useEffect, useRef, useState } from "react";
import { useBlocker } from "@tanstack/react-router";
import { useSaveClosing } from "../../queries/closing";
import { showToast } from "../../utils/toastUtils";
import { askFirst } from "../../utils/askFirst";
import { Button } from "../ui/Button";
import { Segmented } from "../ui/Segmented";
import { STATES, amountOf, dayLabel, draftOf, fractionOf, isPot, linesOf, missing, savedLine, withFraction } from "./closingLogic";
import { PotSheet } from "./PotSheet";

const FRACTIONS = ["1/4", "1/3", "1/2", "2/3", "3/4"];

const CHOICES = [
	{ value: "out", label: STATES.out },
	{ value: "left", label: STATES.left },
];

// onPot: opens the pot, for items counted in pots.
const askDiscard = () => askFirst({ title: "Discard changes?", message: "What you typed in this report is not saved.", action: "Discard" });

const FillRow = ({ item, line, onChange, onPot, typing, onType, rowRef }) => {
	const pick = (state) => {
		if (!isPot(item)) return onChange({ ...line, state });
		return state === "left" ? onPot() : onChange({ state });
	};
	const fractions = useRef(null);
	// The keypad opens after the row does: bring the row above it.
	useEffect(() => {
		const vv = window.visualViewport;
		if (!typing || !vv) return;
		const show = () => fractions.current?.scrollIntoView?.({ block: "nearest" });
		vv.addEventListener("resize", show);
		return () => vv.removeEventListener("resize", show);
	}, [typing]);
	return (
		<li ref={rowRef} className="scroll-mt-20 border-b border-base-200 px-4 py-3 last:border-0">
			<div className="mb-2 flex items-baseline justify-between gap-3">
				<span className="min-w-0 text-base font-semibold leading-[1.7]">{item.name}</span>
				{item.app != null && (
					<span className="flex-none text-[13px] text-muted">
						App: <b className="font-semibold tabular-nums text-base-content">{item.app}</b> left
					</span>
				)}
			</div>
			<div role="group" aria-label={item.name} className="flex items-center gap-2">
				<Segmented className="flex-1" value={line?.state} onChange={pick} options={CHOICES} />
				{isPot(item) ? (
					<button
						type="button"
						onClick={onPot}
						aria-label={`Amount of ${item.name}${line?.amount ? `: ${line.amount} pot` : ""}`}
						className="press flex h-12 w-[104px] items-center justify-between gap-1 rounded-field border border-base-300 bg-base-100 px-3">
						<span className={line?.amount ? "text-base font-semibold tabular-nums" : "text-[13px] text-muted"}>{line?.amount || "Amount"}</span>
						<span className="text-[13px] text-muted">pot</span>
					</button>
				) : (
					<label
						className={`flex h-12 w-[104px] items-center rounded-field border border-base-300 bg-base-100 px-3 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/25 ${line?.state === "none" ? "opacity-40" : ""}`}>
						<input
							value={line?.state === "none" ? "" : (line?.amount ?? "")}
							onChange={(e) => onChange({ ...line, amount: e.target.value })}
							disabled={line?.state === "none"}
							onFocus={onType}
							inputMode="decimal"
							placeholder="Amount"
							aria-label={`Amount of ${item.name}`}
							autoComplete="off"
							maxLength={9}
							className="w-full min-w-0 flex-1 bg-transparent text-base font-semibold tabular-nums outline-none placeholder:text-[13px] placeholder:font-normal placeholder:text-muted"
						/>
						{item.unit && <span className="text-[13px] text-muted">{item.unit}</span>}
					</label>
				)}
			</div>
			{typing && !isPot(item) && line?.state !== "none" && (
				<div ref={fractions} role="group" aria-label={`Fraction of ${item.name}`} className="mt-2 scroll-mb-3 grid grid-cols-5 gap-2 animate-fade-in">
					{FRACTIONS.map((f) => {
						const on = fractionOf(line?.amount) === f;
						return (
							<button
								key={f}
								type="button"
								aria-pressed={on}
								onPointerDown={(e) => e.preventDefault()} // the box keeps the keyboard
								onClick={() => onChange({ ...line, amount: withFraction(line?.amount, f) })}
								className={`press h-11 rounded-field text-[15px] font-semibold tabular-nums transition-colors ${on ? "bg-primary text-primary-content" : "bg-base-200 text-base-content"}`}>
								{f}
							</button>
						);
					})}
				</div>
			)}
		</li>
	);
};

// One day's report to fill in or correct. sheet: closing_sheet(); onDone (admins): back to the day.
const ClosingForm = ({ sheet, queryDay, refetch, onDone }) => {
	const { day, items, report } = sheet;
	const save = useSaveClosing(queryDay);
	const [base, setBase] = useState(report); // the saved report these answers started from
	const [draft, setDraft] = useState(() => draftOf(report));
	const rows = useRef({});
	const [typing, setTyping] = useState(null); // the item whose fractions show; stays until another box, so the list never jumps under a tap
	const [pot, setPot] = useState(null); // { item, open, times }; times: a fresh pot each time it opens
	const setLine = (id, line) => setDraft((d) => ({ ...d, [id]: { state: line.state, amount: line.amount ?? "" } }));
	const closePot = () => setPot((p) => ({ ...p, open: false }));
	const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(base));
	const load = (r) => {
		setBase(r);
		setDraft(draftOf(r));
	};
	// Someone else saved it while nothing was typed here: show theirs.
	const [latest, setLatest] = useState(report);
	if (report !== latest) {
		setLatest(report);
		if (!dirty) load(report);
	}

	useBlocker({ shouldBlockFn: () => dirty && askDiscard().then((yes) => !yes), enableBeforeUnload: () => dirty });

	const open = missing(items, draft);
	const goTo = (item, message) => {
		showToast.error(message);
		rows.current[item.id]?.scrollIntoView?.({ behavior: "smooth", block: "center" });
	};
	const submit = async () => {
		if (open.length) return goTo(open[0], open.length === 1 ? `${open[0].name} is not filled in yet` : `${open.length} items are not filled in yet`);
		const wrong = items.find((i) => draft[i.id].state !== "none" && amountOf(draft[i.id].amount) == null);
		if (wrong) return goTo(wrong, `${wrong.name}: use a number like 3, 1.5 or 1/3`);
		try {
			const saved = await save.mutateAsync({ day, lines: linesOf(items, draft), seen: base?.saved_at });
			load(saved.report);
			onDone?.();
		} catch {
			// The shared toast said why. If someone else saved first, theirs replaces this one.
			const now = (await refetch()).data;
			if (now?.day === day && now.report?.saved_at !== base?.saved_at) load(now.report);
		}
	};
	const cancel = async () => {
		if (!dirty || (await askDiscard())) onDone();
	};

	return (
		<div className="mx-auto max-w-xl pb-24 lg:pb-0">
			<div className="mx-1 mb-3 flex items-baseline justify-between gap-3">
				<h2 className="text-lg font-semibold">{dayLabel(day)}</h2>
				<span className="text-right text-sm text-muted">{base ? savedLine(base, day) : `${items.length - open.length} of ${items.length} filled in`}</span>
			</div>
			<ul className="overflow-hidden rounded-box bg-base-100 shadow-card">
				{items.map((item) => (
					<FillRow
						key={item.id}
						item={item}
						line={draft[item.id]}
						onChange={(line) => setLine(item.id, line)}
						typing={typing === item.id}
						onType={() => setTyping(item.id)}
						onPot={() => setPot((p) => ({ item, open: true, times: (p?.times ?? 0) + 1 }))}
						rowRef={(el) => {
							rows.current[item.id] = el;
						}}
					/>
				))}
			</ul>
			{pot && (
				<PotSheet
					key={pot.times}
					item={pot.item}
					amount={draft[pot.item.id]?.amount}
					open={pot.open}
					onClose={closePot}
					onDone={(line) => {
						setLine(pot.item.id, line);
						closePot();
					}}
				/>
			)}
			<div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-base-300 bg-base-100 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:sticky lg:mt-4 lg:rounded-box lg:border lg:pb-3 [&>*]:flex-1">
				{onDone && (
					<Button variant="danger" onClick={cancel}>
						Cancel
					</Button>
				)}
				<Button onClick={submit} loading={save.isPending} disabled={Boolean(base) && !dirty}>
					{base && !dirty ? "Saved" : "Save"}
				</Button>
			</div>
		</div>
	);
};

export default ClosingForm;
