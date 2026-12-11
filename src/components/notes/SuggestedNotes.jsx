import { useMemo } from "react";
import { useHiddenSuggestions, useNoteSuggestions, useSetSuggestionHidden } from "../../queries/suggestions";
import { useMenuItems } from "../../queries/menu";
import { Button } from "../ui/Button";
import { suggestedRows } from "./suggestedRows";

const KINDS = ["order_note", "item_note"];
const KIND_NAMES = { order_note: "Order note", item_note: "Dish note" };

// The Quick notes page's "Suggested notes": what the POS bar offers from the shop's history, with Hide,
// and what's hidden, with Show again.
const SuggestedNotes = () => {
	const { data, isPending } = useNoteSuggestions(null);
	const { data: hidden = [] } = useHiddenSuggestions(KINDS);
	const { items } = useMenuItems();
	const setHidden = useSetSuggestionHidden();
	const names = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i.name_burmese || i.name_english])), [items]);
	const rows = useMemo(() => suggestedRows(data, (id) => names[id] ?? "Dish"), [data, names]);
	const toggle = (kind, text, hide) => setHidden.mutate({ kind, text, hidden: hide });

	return (
		<section className="mt-6" aria-labelledby="suggested-notes">
			<h2 id="suggested-notes" className="mx-1 mb-0.5 text-sm font-semibold">
				Suggested notes
			</h2>
			<p className="mx-1 mb-2 text-xs text-muted">Typed 3 or more times in 90 days. POS offers them under the note fields. Hide any that shouldn't show.</p>
			<div className="overflow-hidden rounded-box bg-base-100 shadow-card">
				{isPending ? (
					<div className="skeleton m-3 h-10 rounded-field" />
				) : rows.length === 0 ? (
					<p className="px-4 py-8 text-center text-sm text-muted">Nothing typed often enough yet</p>
				) : (
					rows.map((r) => (
						<div key={`${r.kind}:${r.text}`} className="flex items-center gap-3 border-b border-base-200 px-4 py-2.5 last:border-0">
							<span className="min-w-0 flex-1">
								<span className="block truncate text-[15px]">{r.text}</span>
								<span className="block truncate text-xs text-muted">
									{r.where} · {r.uses} times
								</span>
							</span>
							<Button variant="secondary" size="sm" onClick={() => toggle(r.kind, r.text, true)}>
								Hide
							</Button>
						</div>
					))
				)}
			</div>
			{hidden.length > 0 && (
				<>
					<h3 className="mx-1 mb-1.5 mt-4 text-xs font-semibold text-muted">Hidden</h3>
					<div className="overflow-hidden rounded-box bg-base-100 shadow-card">
						{hidden.map((h) => (
							<div key={`${h.kind}:${h.text}`} className="flex items-center gap-3 border-b border-base-200 px-4 py-2.5 last:border-0">
								<span className="min-w-0 flex-1">
									<span className="block truncate text-[15px] text-muted">{h.text}</span>
									<span className="block text-xs text-muted">{KIND_NAMES[h.kind]}</span>
								</span>
								<Button variant="ghost" size="sm" onClick={() => toggle(h.kind, h.text, false)}>
									Show again
								</Button>
							</div>
						))}
					</div>
				</>
			)}
		</section>
	);
};

export default SuggestedNotes;
