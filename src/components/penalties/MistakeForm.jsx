import { useState } from "react";
import { useEmployees, usePhotoUrls } from "../../queries/employees";
import { useSaveMistake } from "../../queries/penalties";
import { useStaffAccess } from "../../queries/settings";
import { DEFAULT_OPENING_DAYS } from "../../constants";
import { toBangkokDateString } from "../../utils/dateUtils";
import { formatBaht } from "../../utils/money";
import { shopDaysIn } from "../../utils/payslip";
import { Avatar } from "../employees/Avatar";
import { payText } from "../employees/employeeLogic";
import { Button } from "../ui/Button";
import { Field, MoneyInput } from "../ui/Field";
import { FormPage } from "../ui/FormPage";
import { DateField } from "../ui/PickerFields";
import { bigShares, splitBySalary } from "./mistakeLogic";

// Add a mistake, or edit one. The people ticked share it by salary; the database makes the same split when saving.
const MistakeForm = ({ mistake, onClose }) => {
	const employees = useEmployees().data ?? [];
	const photos = usePhotoUrls(employees.map((e) => e.photo_path));
	const openingDays = useStaffAccess().data?.openingDays ?? DEFAULT_OPENING_DAYS;
	const save = useSaveMistake();
	const [v, setV] = useState({
		what: mistake?.what ?? "",
		amount: mistake ? String(mistake.amount) : "",
		date: mistake?.happened_on ?? toBangkokDateString(),
		order: mistake?.order_ref ?? "",
		people: mistake?.shares.map((s) => s.employee_id) ?? [],
	});
	const [error, setError] = useState("");
	const set = (patch) => {
		setV((s) => ({ ...s, ...patch }));
		setError("");
	};

	const listed = employees.filter((e) => e.is_active || v.people.includes(e.id));
	const chosen = employees.filter((e) => v.people.includes(e.id));
	const amount = /^\d{1,7}$/.test(v.amount.trim()) ? Number(v.amount) : 0;
	const openDays = shopDaysIn(v.date.slice(0, 7), openingDays);
	const shares = splitBySalary(amount, chosen, openDays);
	const big = bigShares(shares, chosen, openDays);

	const go = async () => {
		if (!v.what.trim()) return setError("Say what happened");
		if (!amount) return setError("Enter the amount in whole baht");
		if (!chosen.length) return setError("Choose who is responsible");
		try {
			await save.mutateAsync({ id: mistake?.id ?? null, what: v.what.trim(), amount, date: v.date, order: v.order.trim().replace(/^#/, ""), people: chosen.map((p) => p.id) });
			onClose();
		} catch {
			// the shared handler has shown the error
		}
	};

	return (
		<FormPage
			open
			onOpenChange={(o) => !o && onClose()}
			title={mistake ? "Edit mistake" : "Add a mistake"}
			footer={
				<>
					<Button variant="danger" disabled={save.isPending} onClick={onClose}>
						Cancel
					</Button>
					<Button loading={save.isPending} onClick={go}>
						Save
					</Button>
				</>
			}>
			<Field label="What happened" maxLength={120} value={v.what} onChange={(e) => set({ what: e.target.value })} />
			<div className="grid grid-cols-2 gap-3">
				<MoneyInput label="Amount" inputMode="numeric" value={v.amount} onChange={(e) => set({ amount: e.target.value })} />
				<DateField label="Day" value={v.date} max={toBangkokDateString()} onChange={(date) => set({ date })} />
			</div>
			<Field label="Order, optional" maxLength={20} value={v.order} onChange={(e) => set({ order: e.target.value })} />
			<div id="responsible" className="mb-1.5 text-[13px] font-medium">
				Who is responsible
			</div>
			<div role="group" aria-labelledby="responsible" className="overflow-hidden rounded-box border border-base-300">
				{listed.map((e) => {
					const on = v.people.includes(e.id);
					return (
						<label key={e.id} className="flex min-h-[56px] cursor-pointer items-center gap-3 border-t border-base-200 px-3.5 py-2 first:border-0">
							<input
								type="checkbox"
								className="checkbox checkbox-primary checkbox-sm"
								checked={on}
								onChange={() => set({ people: on ? v.people.filter((id) => id !== e.id) : [...v.people, e.id] })}
							/>
							<Avatar person={e} url={photos[e.photo_path]} size="sm" />
							<span className="min-w-0 flex-1">
								<span className="block text-[15px] font-semibold">{e.name}</span>
								<span className="block text-[13px] tabular-nums text-muted">{payText(e).replace("/ month", "a month").replace("/ day", "a day")}</span>
							</span>
							{on && <b className="text-[15px] tabular-nums">{formatBaht(shares[e.id])}</b>}
						</label>
					);
				})}
				{chosen.length > 0 && (
					<div className="flex justify-between border-t border-base-300 bg-base-200/60 px-3.5 py-2.5 text-sm font-semibold tabular-nums">
						<span>{chosen.length === 1 ? "1 person" : `${chosen.length} people`}</span>
						<span>{formatBaht(amount)}</span>
					</div>
				)}
			</div>
			{big.length > 0 && <p className="mt-2 rounded-field bg-warning/25 px-3 py-2 text-[13px] text-warning-content">Over 10% of the month’s pay for {big.join(", ")}.</p>}
			{error && (
				<p role="alert" className="mt-2 text-sm text-error-content">
					{error}
				</p>
			)}
		</FormPage>
	);
};

export default MistakeForm;
