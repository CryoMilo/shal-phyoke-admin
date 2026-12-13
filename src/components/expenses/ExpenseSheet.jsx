import { useState } from "react";
import { useAddExpense, useDeleteExpense, useExpenseSuggestions, useUpdateExpense } from "../../queries/expenses";
import { paidFromLabel } from "../../utils/expenseLogic";
import { COIN_NAME } from "../../utils/cashNotes";
import { toBangkokDateString } from "../../utils/dateUtils";
import { formatBaht } from "../../utils/money";
import { Sheet } from "../ui/Sheet";
import { Field, MoneyInput } from "../ui/Field";
import { DateField } from "../ui/PickerFields";
import { Segmented } from "../ui/Segmented";
import { Button } from "../ui/Button";

const PAID_FROM = [
	{ value: "cash_drawer", label: "Cash drawer" },
	{ value: "admin_transfer", label: "Admin transfer" },
];

// The ten most-used names that aren't hidden, as a strip of buttons. A tap fills the name, and the
// last amount if the amount is still empty.
export const SuggestionStrip = ({ onPick }) => {
	const { data = [] } = useExpenseSuggestions();
	// Coins comes first, always: a coin buy is recognised by this exact name.
	const past = data.filter((s) => !s.hidden && s.name.trim().toLowerCase() !== "coins").slice(0, 9);
	const coins = data.find((s) => s.name.trim().toLowerCase() === "coins");
	const top = [{ name: COIN_NAME, last_amount: coins?.last_amount ?? null, coins: true }, ...past];
	return (
		<div className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" role="group" aria-label="Past expenses">
			{top.map((s) => (
				<button
					key={s.name}
					type="button"
					onClick={() => onPick(s)}
					className="press flex-none rounded-selector border border-base-300 bg-base-100 px-3 py-1.5 text-sm">
					{s.name}
					{s.last_amount != null && <span className="ml-1 text-xs text-muted">฿{Number(s.last_amount)}</span>}
				</button>
			))}
		</div>
	);
};

const blank = () => ({ date: toBangkokDateString(), description: "", amount: "", paid_by: "cash_drawer", notes: "" });
const fromRow = (r) => ({
	date: r.date,
	description: r.description || r.category || "",
	amount: String(Number(r.amount)),
	paid_by: r.paid_by === "cash_drawer" ? "cash_drawer" : "admin_transfer",
	notes: r.notes || "",
});

const Detail = ({ row, isAdmin }) => (
	<dl className="grid grid-cols-[110px_1fr] gap-y-2 text-[15px]">
		<dt className="text-muted">Amount</dt>
		<dd className="font-semibold">{formatBaht(row.amount)}</dd>
		{isAdmin && (
			<>
				<dt className="text-muted">Date</dt>
				<dd>{row.date}</dd>
			</>
		)}
		<dt className="text-muted">Paid from</dt>
		<dd>{paidFromLabel(row.paid_by)}</dd>
		<dt className="text-muted">Entered by</dt>
		<dd>{row.recorded_by_name || "–"}</dd>
		{row.notes && (
			<>
				<dt className="text-muted">Note</dt>
				<dd>{row.notes}</dd>
			</>
		)}
	</dl>
);

// row: an expense to show (read-only, Edit turns it into the form); null: a new one.
const Body = ({ row, isAdmin, onClose }) => {
	const [editing, setEditing] = useState(!row);
	const [form, setForm] = useState(() => (row ? fromRow(row) : blank()));
	const [confirmDelete, setConfirmDelete] = useState(false);
	const add = useAddExpense();
	const update = useUpdateExpense();
	const remove = useDeleteExpense();
	const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
	const valid = form.description.trim() && Number(form.amount) > 0;

	const save = async () => {
		if (!valid) return;
		// Staff never send a date: a new expense is today (the default), an edit keeps its day.
		const expense = isAdmin ? form : { ...form, date: row ? undefined : form.date };
		try {
			if (row) await update.mutateAsync({ id: row.id, expense });
			else await add.mutateAsync(expense);
		} catch {
			return; // the shared handler has shown the error
		}
		onClose();
	};
	const del = async () => {
		try {
			await remove.mutateAsync(row.id);
		} catch {
			return;
		}
		onClose();
	};

	const title = row ? form.description || "Expense" : "New expense";
	if (!editing)
		return (
			<Sheet
				open
				onOpenChange={(o) => !o && onClose()}
				title={title}
				action={
					<Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
						Edit
					</Button>
				}>
				<Detail row={row} isAdmin={isAdmin} />
			</Sheet>
		);

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={row ? `Edit ${title}` : title}
			footer={
				<>
					<Button variant="secondary" onClick={() => (row ? setEditing(false) : onClose())}>
						Cancel
					</Button>
					<Button onClick={save} disabled={!valid} loading={add.isPending || update.isPending}>
						{row ? "Save changes" : "Add expense"}
					</Button>
				</>
			}>
			<MoneyInput label="Amount" autoFocus={!row} value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") }))} />
			<Field label="What for" value={form.description} onChange={set("description")} placeholder="e.g. Ice" />
			<SuggestionStrip
				onPick={(s) =>
					setForm((f) => ({
						...f,
						description: s.name,
						amount: f.amount || (s.last_amount != null ? String(Number(s.last_amount)) : ""),
						...(s.coins ? { paid_by: "cash_drawer" } : {}),
					}))
				}
			/>
			<div className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">Paid from</div>
				<Segmented options={PAID_FROM} value={form.paid_by} onChange={(v) => setForm((f) => ({ ...f, paid_by: v }))} />
			</div>
			{isAdmin && <DateField label="Date" value={form.date} onChange={(date) => setForm((f) => ({ ...f, date }))} />}
			<Field label="Note (optional)" value={form.notes} onChange={set("notes")} />
			{row &&
				(confirmDelete ? (
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-sm text-muted">Delete this expense?</span>
						<Button variant="danger" size="sm" onClick={del} loading={remove.isPending}>
							Delete
						</Button>
						<Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
							Keep
						</Button>
					</div>
				) : (
					<Button variant="ghost" size="sm" className="text-error" onClick={() => setConfirmDelete(true)}>
						Delete expense
					</Button>
				))}
		</Sheet>
	);
};

// Mounted only while open, so each opening starts fresh. open: an expense row, "new", or null.
const ExpenseSheet = ({ open, ...rest }) => (open ? <Body key={open === "new" ? "new" : open.id} row={open === "new" ? null : open} {...rest} /> : null);

export default ExpenseSheet;
