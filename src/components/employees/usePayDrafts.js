import { useMemo } from "react";
import { useEmployees, useTimeOff, usePayTrips, useAdvances, usePayslips } from "../../queries/employees";
import { useMistakeShares } from "../../queries/penalties";
import { useStaffAccess } from "../../queries/settings";
import { computePayslip, daysInMonth } from "../../utils/payslip";
import { DEFAULT_OPENING_DAYS } from "../../constants";

// What a saved payslip's inputs are; a draft's are the defaults.
export const slipInputs = (payslip) => ({
	workingDays: payslip?.working_days ?? null,
	reward: payslip ? payslip.reward : null,
	manualLines: payslip?.manual_lines ?? [],
	frozenTrips: payslip?.status === "paid" ? (payslip.lines ?? []).find((l) => l.kind === "trips") ?? null : null,
});

// Every person to pay for `month` ("yyyy-mm"): active people hired by the month's end, plus anyone with a payslip.
// Each: { employee, payslip, slip (computed now), recompute(inputs), stale (saved net differs from now) }.
export const usePayDrafts = (month) => {
	const employees = useEmployees();
	const timeOff = useTimeOff(month);
	const trips = usePayTrips(month);
	const advances = useAdvances(month);
	const mistakes = useMistakeShares(month);
	const payslips = usePayslips(month);
	const openingDays = useStaffAccess().data?.openingDays ?? DEFAULT_OPENING_DAYS;
	const queries = [employees, timeOff, trips, advances, mistakes, payslips];

	const rows = useMemo(() => {
		if (queries.some((q) => !q.data)) return [];
		const end = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
		const slipOf = Object.fromEntries(payslips.data.map((p) => [p.employee_id, p]));
		const by = (list, id) => list.filter((r) => r.employee_id === id);
		return employees.data
			.filter((e) => slipOf[e.id] || (e.is_active && e.hire_date <= end))
			.map((employee) => {
				const payslip = slipOf[employee.id] ?? null;
				const base = {
					employee,
					month,
					openingDays,
					absences: by(timeOff.data, employee.id),
					trips: by(trips.data, employee.id),
					advances: by(advances.data, employee.id),
					mistakes: by(mistakes.data, employee.id),
				};
				// recompute: the editor's live preview as its inputs change.
				const recompute = (inputs) => computePayslip({ ...base, ...slipInputs(payslip), ...inputs });
				const slip = recompute({});
				return { employee, payslip, slip, recompute, stale: !!payslip && Number(payslip.net) !== slip.net };
			});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [month, openingDays, ...queries.map((q) => q.data)]);

	return {
		rows,
		isPending: queries.some((q) => q.isPending),
		isError: queries.some((q) => q.isError),
		refetch: () => queries.forEach((q) => q.refetch()),
	};
};

// The row as it would be saved: Generate (no id) or Save changes.
export const payslipRow = ({ employee, payslip, slip }, month, inputs) => ({
	...(payslip ? { id: payslip.id } : { employee_id: employee.id, month: `${month}-01` }),
	pay_method: slip.payMethod,
	bank_name: slip.payMethod === "bank" ? employee.bank_name : null,
	bank_account: slip.payMethod === "bank" ? employee.bank_account : null,
	working_days: inputs.workingDays ?? null,
	reward: slip.lines.find((l) => l.kind === "reward").on,
	manual_lines: inputs.manualLines ?? [],
	lines: slip.lines,
	net: slip.net,
});
