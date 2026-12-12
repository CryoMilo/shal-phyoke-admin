import { describe, it, expect } from "vitest";
import { overheadMonth, salaryEstimate } from "../overheadLogic";

const line = (id, sector, name, estimate) => ({ id, sector, name, estimate, position: 0 });
const rec = (line_id, amount, paid_date = "2026-12-05", due_date = null) => ({ id: `${line_id}${amount}`, line_id, amount, paid_date, due_date });

describe("salaryEstimate", () => {
	it("adds active staff's monthly salary, or daily rate × 26", () => {
		expect(salaryEstimate([{ is_active: true, salary: 15000 }, { is_active: true, daily_rate: 500 }, { is_active: false, salary: 9000 }])).toBe(28000);
	});
});

describe("overheadMonth", () => {
	const lines = [line("m", "groceries", "Makro", 110000), line("e", "groceries", "Emergency", 5000), line("el", "bills", "Electricity", 8000)];
	const records = [rec("m", 92000), rec("e", 6200), rec("el", 9200, null, "2026-12-20")];
	const payslips = [{ net: 14000 }];
	const staff = [{ is_active: true, salary: 15000 }, { is_active: true, salary: 14000 }];

	it("counts the higher of estimate and paid while the month runs; unpaid records don't count", () => {
		const m = overheadMonth({ lines, records, payslips, staff, finished: false });
		const by = Object.fromEntries(m.sectors.flatMap((s) => s.lines).map((l) => [l.name, l]));
		expect(by.Makro).toMatchObject({ paid: 92000, counts: 110000, over: false });
		expect(by.Emergency).toMatchObject({ paid: 6200, counts: 6200, over: true });
		expect(by.Electricity).toMatchObject({ paid: 0, counts: 8000, unpaid: [expect.objectContaining({ amount: 9200 })] });
		expect(m.salaries).toMatchObject({ estimate: 29000, paid: 14000, counts: 29000 });
		expect(m.total).toBe(110000 + 6200 + 8000 + 29000);
		expect(m.paid).toBe(92000 + 6200 + 14000);
		expect(m.unpaid).toHaveLength(1);
	});

	it("counts only the real figures once the month is over", () => {
		const m = overheadMonth({ lines, records, payslips, staff, finished: true });
		expect(m.total).toBe(92000 + 6200 + 0 + 14000);
	});
});
