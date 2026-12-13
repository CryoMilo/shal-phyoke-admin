import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Button } from "../components/ui/Button";
import { NoteCounter } from "../components/cash/NoteCounter";
import { TodayCounts } from "../components/cash/TodayCounts";
import { useCashNextStep, useRecordCashCount } from "../queries/cash";
import { useAuth } from "../contexts/AuthContext";
import { emptyNotes, notesTotal } from "../utils/cashNotes";
import { formatBaht } from "../utils/money";
import { showToast } from "../utils/toastUtils";

const TITLES = { opening: "Opening count", close0: "Close the morning", close1: "Close the evening" };
const SAVED = { opening: "Opening count saved", close0: "Morning count saved", close1: "Evening count saved" };

// The count is blind: staff see the totals of the notes they placed, never what there should be.
const CountCash = () => {
	const { data: step } = useCashNextStep();
	const record = useRecordCashCount();
	const { profile } = useAuth();
	const [notes, setNotes] = useState({ drawer: emptyNotes(), bag: emptyNotes() });
	const [picked, setPicked] = useState("drawer");
	const [saved, setSaved] = useState(null);

	// An undone count comes back to count again, its notes filled in.
	const recount = (c) => {
		setNotes({ drawer: { ...emptyNotes(), ...(c.drawer_notes ?? {}) }, bag: { ...emptyNotes(), ...(c.bag_notes ?? {}) } });
		setPicked(c.kind === "close" ? "drawer" : "bag");
		setSaved(null);
	};
	const today = <TodayCounts onUndone={recount} />;

	if (!step) return null;
	const key = step.next === "close" ? `close${Math.min(step.closes, 1)}` : step.next;
	const isOpening = step.next === "opening";
	const tab = isOpening ? "bag" : picked;
	const totals = { drawer: notesTotal(notes.drawer), bag: notesTotal(notes.bag) };
	const setTab = (t) => (v) => setNotes((n) => ({ ...n, [t]: typeof v === "function" ? v(n[t]) : v }));

	const save = () =>
		record.mutate(
			{ kind: step.next, drawerNotes: isOpening ? null : notes.drawer, bagNotes: notes.bag },
			{
				onSuccess: () => setSaved({ title: SAVED[key], slip: !isOpening, ...totals }),
				onError: (e) => showToast.error(e?.message || "Couldn't save the count"),
			}
		);

	if (saved)
		return (
			<div className="mx-auto flex min-h-full max-w-md flex-col px-5 pb-6">
				<div className="flex flex-1 flex-col items-center justify-center gap-2.5 py-10 text-center">
					<span className="grid size-16 place-items-center rounded-full bg-success/25 text-success-content">
						<Check className="size-8" strokeWidth={2.4} aria-hidden />
					</span>
					<h2 className="text-[22px] font-bold">{saved.title}</h2>
					{saved.slip && <p className="text-[14.5px] text-muted">The slip is printing. Roll the drawer money with it.</p>}
					<dl className="mt-2.5 flex w-full flex-col gap-1.5 rounded-box bg-base-200 px-3.5 py-3 text-[15px]">
						{saved.slip && (
							<div className="flex justify-between">
								<dt className="text-muted">Drawer</dt>
								<dd className="font-bold tabular-nums">{formatBaht(saved.drawer)}</dd>
							</div>
						)}
						<div className="flex justify-between">
							<dt className="text-muted">Change bag</dt>
							<dd className="font-bold tabular-nums">{formatBaht(saved.bag)}</dd>
						</div>
						<div className="flex justify-between">
							<dt className="text-muted">Counted by</dt>
							<dd>{profile?.full_name ?? profile?.email}</dd>
						</div>
					</dl>
				</div>
				<div className="pb-4">{today}</div>
				<Link to="/orders" className="btn btn-block h-13 border-0 bg-base-200 font-semibold shadow-none press">
					Back to orders
				</Link>
			</div>
		);

	if (step.next === "done")
		return (
			<div className="mx-auto max-w-md px-5 pb-6">
				<p className="py-10 text-center text-muted">Both sessions are counted today.</p>
				{today}
			</div>
		);

	return (
		<div className="mx-auto flex min-h-full max-w-md flex-col px-5 pb-6">
			<div className="pb-3 pt-1">
				<h2 className="text-[22px] font-bold tracking-[-0.01em]">{TITLES[key]}</h2>
				<p className="mt-1 text-sm text-muted">Tap a note to add it. Hold it to keep adding.</p>
			</div>
			{!isOpening && (
				<div role="tablist" className="mb-3.5 grid grid-cols-2 rounded-field bg-base-200 p-[3px]">
					{[
						["drawer", "Drawer"],
						["bag", "Change bag"],
					].map(([t, label]) => (
						<button
							key={t}
							type="button"
							role="tab"
							aria-selected={tab === t}
							onClick={() => setPicked(t)}
							className={`flex h-10 flex-col items-center justify-center rounded-[6px] text-[15px] font-medium leading-tight ${
								tab === t ? "bg-base-100 shadow-[0_1px_3px_oklch(0%_0_0/0.12)]" : "text-muted"
							}`}>
							{label}
							<small className={`text-xs font-medium tabular-nums ${tab === t ? "" : "text-muted"}`}>{formatBaht(totals[t])}</small>
						</button>
					))}
				</div>
			)}
			<NoteCounter value={notes[tab]} onChange={setTab(tab)} />
			<div className="mt-auto flex flex-col gap-2.5 pt-3">
				<div className="flex items-baseline justify-between">
					<span className="text-sm text-muted">{tab === "drawer" ? "Drawer counted" : "Change bag counted"}</span>
					<span className="text-[26px] font-bold tracking-[-0.01em] tabular-nums">{formatBaht(totals[tab])}</span>
				</div>
				{tab === "drawer" ? (
					<Button block onClick={() => setPicked("bag")}>
						Next: change bag
					</Button>
				) : (
					<Button block loading={record.isPending} onClick={save}>
						Save count
					</Button>
				)}
			</div>
			{today}
		</div>
	);
};

export default CountCash;
