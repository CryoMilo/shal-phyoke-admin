import { useExpenseSuggestions } from "../../queries/expenses";
import { useSetSuggestionHidden } from "../../queries/suggestions";
import { useQueryClient } from "@tanstack/react-query";
import { expenseKeys } from "../../queries/expenses";
import { formatBaht } from "../../utils/money";
import { Button } from "../ui/Button";

// The library of past names (admins): how often each was used and its last amount, with Hide /
// Show again. Hidden names leave the + Expense strip.
const ExpenseSuggestions = () => {
	const { data = [], isPending } = useExpenseSuggestions();
	const setHidden = useSetSuggestionHidden();
	const client = useQueryClient();
	const toggle = (s) =>
		setHidden.mutate({ kind: "expense", text: s.name, hidden: !s.hidden }, { onSuccess: () => client.invalidateQueries({ queryKey: expenseKeys.suggestions }) });
	if (isPending) return <div className="skeleton h-40 rounded-box" />;
	if (data.length === 0) return <p className="rounded-box bg-base-100 px-4 py-10 text-center text-sm text-muted shadow-card">No expenses yet</p>;
	return (
		<ul className="overflow-hidden rounded-box bg-base-100 shadow-card">
			{data.map((s, i) => (
				<li key={s.name} className="flex items-center gap-3 border-b border-base-200 px-4 py-2.5 last:border-0">
					<span className="w-6 shrink-0 text-right text-xs text-muted tabular-nums">{s.hidden ? "" : i + 1}</span>
					<span className="min-w-0 flex-1">
						<span className={`block truncate text-[15px] ${s.hidden ? "text-muted line-through" : ""}`}>{s.name}</span>
						<span className="block text-xs text-muted">
							{s.uses} times · last {formatBaht(s.last_amount)}
						</span>
					</span>
					<Button variant={s.hidden ? "ghost" : "secondary"} size="sm" onClick={() => toggle(s)}>
						{s.hidden ? "Show again" : "Hide"}
					</Button>
				</li>
			))}
		</ul>
	);
};

export default ExpenseSuggestions;
