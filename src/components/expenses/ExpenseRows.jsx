import { dayTitle, groupByDay, paidFromLabel, expenseName } from "../../utils/expenseLogic";
import { formatBaht } from "../../utils/money";

const plural = (n) => `${n} expense${n === 1 ? "" : "s"}`;
// Expenses grouped by day, newest first; each day with its total and count.
const ExpenseRows = ({ rows, onOpen, empty = "No expenses" }) => {
	const days = groupByDay(rows);
	if (days.length === 0) return <p className="rounded-box bg-base-100 px-4 py-10 text-center text-sm text-muted shadow-card">{empty}</p>;
	return days.map((d) => (
		<section key={d.date} className="mb-4">
			<h3 className="mx-1 mb-1.5 flex justify-between text-xs font-semibold text-muted">
				<span>{dayTitle(d.date)}</span>
				<span>
					{formatBaht(d.total)} · {plural(d.count)}
				</span>
			</h3>
			<ul className="overflow-hidden rounded-box bg-base-100 shadow-card">
				{d.rows.map((r) => (
					<li key={r.id}>
						<button type="button" onClick={() => onOpen(r)} className="press flex w-full items-center gap-3 border-b border-base-200 px-4 py-3 text-left last:border-0 hover:bg-base-200/40">
							<span className="min-w-0 flex-1">
								<span className="block truncate text-[15px] font-medium">{expenseName(r)}</span>
								<span className="block truncate text-xs text-muted">
									{paidFromLabel(r.paid_by)}
									{r.recorded_by_name && ` · ${r.recorded_by_name}`}
								</span>
							</span>
							<span className="shrink-0 font-semibold tabular-nums">{formatBaht(r.amount)}</span>
						</button>
					</li>
				))}
			</ul>
		</section>
	));
};

export default ExpenseRows;
