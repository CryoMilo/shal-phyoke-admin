import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEmployees, usePhotoUrls } from "../../queries/employees";
import { useDeleteMistake, useMistakes } from "../../queries/penalties";
import { formatBaht } from "../../utils/money";
import { Avatar } from "../employees/Avatar";
import { dayLabel, monthLabel, shiftMonth, shortDate, thisMonth } from "../employees/employeeLogic";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Sheet } from "../ui/Sheet";
import { Skeleton } from "../ui/Skeleton";
import MistakeForm from "./MistakeForm";

// Who pays what. It can change until a payslip with a share of it is paid.
const MistakeSheet = ({ mistake: m, people, photos, onEdit, onClose }) => {
	const [sure, setSure] = useState(false);
	const remove = useDeleteMistake();
	const go = async () => {
		if (!sure) return setSure(true);
		await remove.mutateAsync(m.id).catch(() => {}); // the shared handler has shown the error
		onClose();
	};
	const facts = [["Day", dayLabel(m.happened_on)], ...(m.order_ref ? [["Order", `#${m.order_ref}`]] : []), ["Full amount", formatBaht(m.amount)]];
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={m.what}
			footer={
				!m.locked && (
					<>
						<Button variant="danger" loading={remove.isPending} onClick={go}>
							{sure ? "Yes, delete" : "Delete"}
						</Button>
						<Button variant="secondary" disabled={remove.isPending} onClick={onEdit}>
							Edit
						</Button>
					</>
				)
			}>
			<dl className="text-[15px]">
				{facts.map(([label, value]) => (
					<div key={label} className="flex justify-between gap-4 border-t border-base-300 py-2.5 first:border-0">
						<dt className="text-muted">{label}</dt>
						<dd className="text-right font-medium tabular-nums">{value}</dd>
					</div>
				))}
			</dl>
			<ul className="mt-1.5 border-t border-base-300">
				{m.shares.map((s) => {
					const p = people[s.employee_id] ?? { id: s.employee_id, name: "Unknown" };
					return (
						<li key={s.employee_id} className="flex min-h-[56px] items-center gap-3 border-t border-base-200 py-2 first:border-0">
							<Avatar person={p} url={photos[p.photo_path]} size="sm" />
							<span className="min-w-0 flex-1">
								<span className="block text-[15px] font-semibold">{p.name}</span>
								<span className="block text-[13px] text-muted">{monthLabel(s.pay_month.slice(0, 7)).split(" ")[0]} payslip</span>
							</span>
							<b className="text-[15px] tabular-nums">{formatBaht(s.amount)}</b>
						</li>
					);
				})}
			</ul>
			{m.locked && <p className="mt-1 text-[13px] text-muted">Part of this is already paid, so it can’t be changed.</p>}
		</Sheet>
	);
};

// Employees › Mistakes (approved mockup 2026-12-24): each month's mistakes, newest first.
const MistakesTab = () => {
	const [month, setMonth] = useState(thisMonth);
	const [open, setOpen] = useState(null);
	const [form, setForm] = useState(null); // { mistake } to edit, {} to add
	const q = useMistakes(month);
	const employees = useEmployees().data ?? [];
	const people = Object.fromEntries(employees.map((e) => [e.id, e]));
	const photos = usePhotoUrls(employees.map((e) => e.photo_path));
	const list = q.data ?? [];
	const who = (m) => (m.shares.length === 1 ? (people[m.shares[0].employee_id]?.name ?? "1 person") : `${m.shares.length} people`);
	const square = "btn btn-square btn-sm size-10 border-base-300 bg-base-100 press";
	return (
		<div className="mx-auto max-w-xl">
			<div className="mb-3.5 flex items-center gap-2">
				<button type="button" aria-label="Previous month" className={square} onClick={() => setMonth(shiftMonth(month, -1))}>
					<ChevronLeft size={18} />
				</button>
				<b className="flex-1 text-center text-[15px]">{monthLabel(month)}</b>
				<button type="button" aria-label="Next month" disabled={month >= thisMonth()} className={square} onClick={() => setMonth(shiftMonth(month, 1))}>
					<ChevronRight size={18} />
				</button>
				<Button size="sm" onClick={() => setForm({})}>
					<Plus size={16} aria-hidden /> Add
				</Button>
			</div>
			{q.isError && !q.data ? (
				<ErrorState title="Couldn’t load mistakes" onRetry={q.refetch} />
			) : !q.data ? (
				<Skeleton lines={4} />
			) : !list.length ? (
				<p className="rounded-box bg-base-100 p-6 text-center text-sm text-muted shadow-card">No mistakes this month.</p>
			) : (
				<>
					<h3 className="mx-1 mb-1.5 text-[13.5px] font-semibold tabular-nums text-muted">
						{list.length === 1 ? "1 mistake" : `${list.length} mistakes`} · {formatBaht(list.reduce((n, m) => n + m.amount, 0))}
					</h3>
					<div className="overflow-hidden rounded-box bg-base-100 shadow-card">
						{list.map((m) => (
							<button
								key={m.id}
								type="button"
								onClick={() => setOpen(m)}
								className="press flex min-h-[56px] w-full items-center gap-3 border-t border-base-200 px-4 py-2.5 text-left outline-none first:border-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
								<span className="min-w-0 flex-1">
									<span className="block text-[15px] font-semibold">{m.what}</span>
									<span className="block text-[13px] tabular-nums text-muted">
										{shortDate(m.happened_on)} · {who(m)}
									</span>
								</span>
								<b className="shrink-0 text-[15px] tabular-nums">{formatBaht(m.amount)}</b>
							</button>
						))}
					</div>
				</>
			)}
			{open && (
				<MistakeSheet
					mistake={open}
					people={people}
					photos={photos}
					onClose={() => setOpen(null)}
					onEdit={() => {
						setForm({ mistake: open });
						setOpen(null);
					}}
				/>
			)}
			{form && <MistakeForm mistake={form.mistake} onClose={() => setForm(null)} />}
		</div>
	);
};

export default MistakesTab;
