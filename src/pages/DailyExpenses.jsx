import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useExpensesBetween } from "../queries/expenses";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { dayTitle, rangeFor, rangeTotals, shiftAnchor } from "../utils/expenseLogic";
import { toBangkokDateString } from "../utils/dateUtils";
import { formatBaht } from "../utils/money";
import { Segmented } from "../components/ui/Segmented";
import { Button } from "../components/ui/Button";
import { ErrorState } from "../components/ui/ErrorState";
import ExpenseRows from "../components/expenses/ExpenseRows";
import ExpenseCalendar from "../components/expenses/ExpenseCalendar";
import ExpenseSuggestions from "../components/expenses/ExpenseSuggestions";
import ExpenseSheet from "../components/expenses/ExpenseSheet";

const plural = (n) => `${n} expense${n === 1 ? "" : "s"}`;
const yesterday = () => toBangkokDateString(new Date(Date.now() - 864e5));

const AddButton = ({ onClick }) => (
	<Button className="h-11 min-h-11 shrink-0" onClick={onClick}>
		<Plus className="size-[18px]" aria-hidden />
		Expense
	</Button>
);

// Staff: today's total, + Expense, and today's and yesterday's rows (the database allows no more).
const StaffView = ({ onAdd, onOpen }) => {
	const today = toBangkokDateString();
	const q = useExpensesBetween(yesterday(), today);
	const rows = q.data ?? [];
	const todays = rangeTotals(rows.filter((r) => r.date === today));
	return (
		<>
			<div className="mb-4 flex items-center justify-between gap-3 rounded-box bg-base-100 p-4 shadow-card">
				<div>
					<div className="text-xs text-muted">Today</div>
					<div className="text-2xl font-bold tabular-nums">{formatBaht(todays.total)}</div>
					<div className="text-xs text-muted">{plural(todays.count)}</div>
				</div>
				<AddButton onClick={onAdd} />
			</div>
			{q.isError ? (
				<ErrorState title="Couldn't load the expenses" onRetry={q.refetch} />
			) : q.isPending ? (
				<div className="skeleton h-40 rounded-box" />
			) : (
				<ExpenseRows rows={rows} onOpen={onOpen} empty="No expenses today or yesterday" />
			)}
		</>
	);
};

const AdminView = ({ onAdd, onOpen }) => {
	const desktop = useMediaQuery("(min-width: 1024px)");
	const [tab, setTab] = useState("expenses");
	const [mode, setMode] = useState("day");
	const [view, setView] = useState("rows");
	const [anchor, setAnchor] = useState(toBangkokDateString);
	const [picked, setPicked] = useState(null);
	const range = rangeFor(mode, anchor);
	const q = useExpensesBetween(range.from, range.to);
	const rows = q.data ?? [];
	const totals = rangeTotals(rows);

	// The calendar is a month view; picking it moves the range to Month.
	const changeView = (v) => {
		setView(v);
		if (v === "calendar") setMode("month");
	};
	const changeMode = (m) => {
		setMode(m);
		if (m !== "month") setView("rows");
		setPicked(null);
	};
	const shift = (dir) => {
		setAnchor((a) => shiftAnchor(mode, a, dir));
		setPicked(null);
	};

	return (
		<>
			<div className="mb-3 flex items-center gap-3">
				<Segmented
					className="flex-1 md:max-w-xs"
					options={[
						{ value: "expenses", label: "Expenses" },
						{ value: "suggestions", label: "Suggestions" },
					]}
					value={tab}
					onChange={setTab}
				/>
				<span className="flex-1 max-md:hidden" />
				<AddButton onClick={onAdd} />
			</div>

			{tab === "suggestions" ? (
				<ExpenseSuggestions />
			) : (
				<>
					<div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-box bg-base-100 p-2 shadow-card">
						<Segmented
							className="w-full sm:w-auto"
							options={[
								{ value: "day", label: "Day" },
								{ value: "week", label: "Week" },
								{ value: "month", label: "Month" },
							]}
							value={mode}
							onChange={changeMode}
						/>
						<div className="flex items-center gap-1">
							<Button variant="ghost" size="sm" aria-label="Previous" onClick={() => shift(-1)}>
								<ChevronLeft className="size-5" aria-hidden />
							</Button>
							<span className="min-w-32 text-center text-sm font-semibold">{range.label}</span>
							<Button variant="ghost" size="sm" aria-label="Next" onClick={() => shift(1)}>
								<ChevronRight className="size-5" aria-hidden />
							</Button>
						</div>
						<Segmented
							className="w-full sm:w-auto"
							options={[
								{ value: "rows", label: "Rows" },
								{ value: "calendar", label: "Calendar" },
							]}
							value={view}
							onChange={changeView}
						/>
					</div>
					<p className="mx-1 mb-2 text-sm">
						<span className="font-semibold tabular-nums">{formatBaht(totals.total)}</span>
						<span className="text-muted"> · {plural(totals.count)}</span>
					</p>

					{q.isError ? (
						<ErrorState title="Couldn't load the expenses" onRetry={q.refetch} />
					) : q.isPending ? (
						<div className="skeleton h-60 rounded-box" />
					) : view === "calendar" ? (
						<>
							<ExpenseCalendar anchor={anchor} rows={rows} selected={picked} onSelectDay={setPicked} onOpen={onOpen} desktop={desktop} />
							{picked && (
								<div className="mt-4">
									<ExpenseRows rows={rows.filter((r) => r.date === picked)} onOpen={onOpen} empty={`No expenses on ${dayTitle(picked)}`} />
								</div>
							)}
						</>
					) : (
						<ExpenseRows rows={rows} onOpen={onOpen} />
					)}
				</>
			)}
		</>
	);
};

// Daily buying (ice, gas, vegetables). Admins see every day; staff today and yesterday only.
const DailyExpenses = () => {
	const { isAdmin } = useAuth();
	// open: null (closed), "new", or the expense row being viewed.
	const [open, setOpen] = useState(null);
	const View = isAdmin ? AdminView : StaffView;
	return (
		<div className="mx-auto max-w-3xl lg:max-w-none">
			<View onAdd={() => setOpen("new")} onOpen={setOpen} />
			<ExpenseSheet open={open} isAdmin={isAdmin} onClose={() => setOpen(null)} />
		</div>
	);
};

export default DailyExpenses;
