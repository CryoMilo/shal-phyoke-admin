import { useMemo, useState } from "react";
import { useQuickNotes, notesByIds } from "../../../queries/quickNotes";
import { comboUnitPrice, defaultPicks, picksValid } from "../../../utils/comboLogic";
import { formatBaht } from "../../../utils/money";
import { Sheet } from "../../ui/Sheet";
import { Button } from "../../ui/Button";
import { ChoiceTile } from "../../ui/ChoiceTile";

const sellable = (i) => Boolean(i?.is_active && !i.archived_at && !i.out_by?.length);
const inStock = (picks, byId) => Object.fromEntries(Object.entries(picks).map(([step, ids]) => [step, ids.filter((id) => byId[id]?.left !== 0)]));
const nameOf = (i, o) => i?.name_burmese || o?.name_burmese || i?.name_english || "Dish";
const qtyBtn = "press flex size-12 items-center justify-center rounded-field bg-primary/20 text-xl";

// One picked dish's note: its quick-note chips and a free note, joined like NoteForm's.
const DishNote = ({ dish, value, onChange }) => {
	const { notes } = useQuickNotes();
	const chips = notesByIds(notes, dish?.quick_note_ids ?? []).flatMap((n) => n.options ?? []);
	const parts = (value || "").split(", ").filter(Boolean);
	const on = parts.filter((p) => chips.includes(p));
	const free = parts.filter((p) => !chips.includes(p)).join(", ");
	const write = (picked, text) => onChange([...picked, ...(text.trim() ? [text.trim()] : [])].join(", ") || null);
	return (
		<div className="mt-2 rounded-field bg-base-200 p-3">
			{chips.length > 0 && (
				<div className="mb-2 flex flex-wrap gap-2">
					{chips.map((c) => (
						<ChoiceTile key={c} selected={on.includes(c)} onToggle={(sel) => write(sel ? [...on, c] : on.filter((x) => x !== c), free)}>
							{c}
						</ChoiceTile>
					))}
				</div>
			)}
			<input
				aria-label={`Note for ${nameOf(dish)}`}
				defaultValue={free}
				onChange={(e) => write(on, e.target.value)}
				placeholder="Note"
				className="h-11 w-full rounded-field border border-base-300 bg-base-100 px-3 text-[15px] outline-none focus:border-primary"
			/>
		</div>
	);
};

const fromChoices = (choices) => {
	const picks = {};
	const notes = {};
	for (const c of choices || []) {
		(picks[c.step_id] ||= []).push(c.menu_item_id);
		if (c.note) notes[`${c.step_id}:${c.menu_item_id}`] = c.note;
	}
	return { picks, notes };
};

// Order a combo: each step's dish (or a pick among its dishes), a note per dish, and how many.
// line: an existing cart line to change its picks; else a new one is added.
const Body = ({ combo, byId, line, onConfirm, onClose }) => {
	const start = useMemo(
		() => (line && !line.choicesStale ? fromChoices(line.choices) : { picks: inStock(defaultPicks(combo, byId), byId), notes: {} }),
		[combo, byId, line]
	);
	const [picks, setPicks] = useState(start.picks);
	const [notes, setNotes] = useState(start.notes);
	const [noteOpen, setNoteOpen] = useState(null);
	const [quantity, setQuantity] = useState(line?.quantity ?? 1);
	const steps = combo.combo_steps || [];
	const valid = picksValid(combo, picks);
	const each = comboUnitPrice(combo, picks);

	const toggle = (step, id) =>
		setPicks((p) => {
			const now = p[step.id] || [];
			if (now.includes(id)) return { ...p, [step.id]: now.filter((x) => x !== id) };
			if (step.max_pick === 1) return { ...p, [step.id]: [id] };
			return now.length < step.max_pick ? { ...p, [step.id]: [...now, id] } : p;
		});

	const add = () =>
		onConfirm({
			quantity,
			choices: steps.flatMap((s) =>
				(picks[s.id] || []).map((id) => {
					const o = s.options.find((x) => x.menu_item_id === id);
					return {
						step_id: s.id,
						menu_item_id: id,
						name_burmese: nameOf(byId[id], o),
						quantity: o?.quantity ?? 1,
						extra_price: Number(o?.extra_price || 0),
						note: notes[`${s.id}:${id}`] || null,
					};
				})
			),
		});

	const noteButton = (s, id) => {
		const key = `${s.id}:${id}`;
		return (
			<button type="button" onClick={() => setNoteOpen(noteOpen === key ? null : key)} className="press min-h-8 text-sm font-medium text-note">
				{notes[key] ? `“${notes[key]}”` : "+ Note"}
			</button>
		);
	};
	const noteEditor = (s, id) =>
		noteOpen === `${s.id}:${id}` && (
			<DishNote dish={byId[id]} value={notes[`${s.id}:${id}`]} onChange={(v) => setNotes((n) => ({ ...n, [`${s.id}:${id}`]: v }))} />
		);

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={combo.name_burmese}
			description={combo.name_english || undefined}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cancel
					</Button>
					<Button disabled={!valid} onClick={add}>
						{line ? "Save" : "Add to order"} · {formatBaht(each * quantity)}
					</Button>
				</>
			}>
			{line?.choicesStale && <p className="mb-3 rounded-field bg-base-200 px-3 py-2 text-sm">This combo changed. Pick again.</p>}
			{steps.map((s) => {
				const fixed = s.options.length === 1;
				const chosen = picks[s.id] || [];
				return (
					<section key={s.id} className="border-b border-base-200 py-3 last:border-0">
						<p className="text-xs font-semibold text-muted">
							{s.label}
							{!fixed && ` · pick ${s.min_pick === s.max_pick ? s.max_pick : `${s.min_pick}–${s.max_pick}`}`}
						</p>
						{fixed ? (
							<div className="mt-1 flex items-center justify-between gap-2">
								<span className="font-medium">
									{s.options[0].quantity > 1 && `${s.options[0].quantity}× `}
									{nameOf(byId[s.options[0].menu_item_id], s.options[0])}
								</span>
								{noteButton(s, s.options[0].menu_item_id)}
							</div>
						) : (
							<div className="mt-2 flex flex-wrap gap-2">
								{s.options.map((o) => {
									const out = !sellable(byId[o.menu_item_id]) || (byId[o.menu_item_id].left === 0 && !chosen.includes(o.menu_item_id));
									return (
										<span key={o.menu_item_id} className={out ? "pointer-events-none opacity-50 line-through" : ""}>
											<ChoiceTile selected={chosen.includes(o.menu_item_id)} onToggle={() => !out && toggle(s, o.menu_item_id)}>
												{o.quantity > 1 && `${o.quantity}× `}
												{nameOf(byId[o.menu_item_id], o)}
												{Number(o.extra_price) > 0 && <span className="text-xs opacity-75">+฿{Number(o.extra_price)}</span>}
											</ChoiceTile>
										</span>
									);
								})}
							</div>
						)}
						{fixed
							? noteEditor(s, s.options[0].menu_item_id)
							: chosen.map((id) => (
									<div key={id} className="mt-1">
										<div className="flex items-center justify-between gap-2 text-sm">
											<span>{nameOf(byId[id])}</span>
											{noteButton(s, id)}
										</div>
										{noteEditor(s, id)}
									</div>
								))}
					</section>
				);
			})}
			<div className="mt-4 flex items-center justify-center gap-5">
				<button type="button" aria-label="Less" className={qtyBtn} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
					−
				</button>
				<span className="w-8 text-center text-2xl font-semibold tabular-nums">{quantity}</span>
				<button type="button" aria-label="More" className={qtyBtn} onClick={() => setQuantity((q) => q + 1)}>
					+
				</button>
			</div>
		</Sheet>
	);
};

// Mounted only while open, so each opening starts from the defaults (or the line's picks).
const ComboSheet = ({ combo, ...rest }) => (combo ? <Body key={`${combo.id}-${rest.line?.cart_id ?? "new"}`} combo={combo} {...rest} /> : null);

export default ComboSheet;
