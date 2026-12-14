import { monthGrid, dayPills, groupByDay, expenseName } from "../../utils/expenseLogic";
import { toBangkokDateString } from "../../utils/dateUtils";
import { formatBaht } from "../../utils/money";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// A month of square, clickable days. Desktop: the day's total and its names as pills (2 and
// "See n more" past 3); phones: the total and count only.
const ExpenseCalendar = ({ anchor, rows, selected, onSelectDay, onOpen, desktop }) => {
	const byDay = Object.fromEntries(groupByDay(rows).map((d) => [d.date, d]));
	const today = toBangkokDateString();
	return (
		<div className="rounded-box bg-base-100 p-2 shadow-card md:p-3">
			<div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted">
				{WEEKDAYS.map((w) => (
					<span key={w}>{desktop ? w : w[0]}</span>
				))}
			</div>
			<div className="grid grid-cols-7 gap-1">
				{monthGrid(anchor).flat().map((date, i) => {
					if (!date) return <span key={`pad-${i}`} aria-hidden className="aspect-square" />;
					const d = byDay[date];
					const { pills, more } = dayPills(d?.rows ?? []);
					const on = selected === date;
					return (
						// A div, not a button: pills inside are buttons of their own.
						<div
							key={date}
							role="button"
							tabIndex={0}
							aria-pressed={on}
							aria-label={`${date}${d ? `, ${formatBaht(d.total)}` : ""}`}
							onClick={() => onSelectDay(date)}
							onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelectDay(date)}
							className={`press flex aspect-square min-w-0 cursor-pointer flex-col overflow-hidden rounded-field border p-1 text-left transition-colors md:p-1.5 ${
								on ? "border-primary bg-primary/10" : "border-base-200 hover:border-base-300"
							}`}>
							<span
								className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs ${
									date === today ? "bg-primary font-bold text-primary-content" : "text-muted"
								}`}>
								{Number(date.slice(8))}
							</span>
							{d && (
								<>
									<span className="truncate text-xs font-semibold tabular-nums">{formatBaht(d.total)}</span>
									{desktop ? (
										<span className="mt-0.5 flex min-w-0 flex-col gap-0.5">
											{pills.map((r) => (
												<button
													key={r.id}
													type="button"
													onClick={(e) => {
														e.stopPropagation();
														onOpen(r);
													}}
													className="truncate rounded-full bg-base-200 px-1.5 text-left text-[11px] hover:bg-base-300">
													{expenseName(r)}
												</button>
											))}
											{more > 0 && <span className="truncate px-1.5 text-[11px] font-medium text-muted">See {more} more</span>}
										</span>
									) : (
										<span className="text-[10px] text-muted">{d.count}</span>
									)}
								</>
							)}
						</div>
					);
				})}
			</div>
		</div>
	);
};

export default ExpenseCalendar;
