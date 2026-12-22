import { describe, it, expect, vi, afterEach } from "vitest";
import { docStatus, groupRequests, requestDates, shiftMonth } from "../employeeLogic";
import { birthdayIn, ageOn } from "../birthdays";
import { upgradePermissions } from "../../../api/settings";

vi.mock("../../../services/supabase", () => ({ supabase: {} }));
afterEach(() => vi.useRealTimers());
const today = (ymd) => vi.useFakeTimers({ now: new Date(`${ymd}T05:00:00Z`), toFake: ["Date"] });

describe("docStatus", () => {
	it("tags expired, due within 30 days, valid and no expiry", () => {
		today("2026-12-12");
		expect(docStatus({ expires_on: "2026-12-10" })).toMatchObject({ tone: "error", label: "Expired 2 days ago" });
		expect(docStatus({ expires_on: "2026-12-12" })).toMatchObject({ tone: "warning", label: "Expires today" });
		expect(docStatus({ expires_on: "2027-01-11" })).toMatchObject({ tone: "warning", label: "30 days left" });
		expect(docStatus({ expires_on: "2027-01-12" })).toMatchObject({ tone: "success", label: "Valid" });
		expect(docStatus({ expires_on: null })).toMatchObject({ tone: "neutral", label: "No expiry" });
	});
});

describe("groupRequests", () => {
	it("joins one request's days and keeps single days apart", () => {
		const rows = [
			{ id: "b", request_id: "r1", absence_date: "2026-12-27", points: 1 },
			{ id: "a", request_id: "r1", absence_date: "2026-12-26", points: 1 },
			{ id: "c", request_id: null, absence_date: "2026-12-05", points: 0.5 },
		];
		const groups = groupRequests(rows);
		expect(groups).toHaveLength(2);
		expect(requestDates(groups[0])).toBe("Sat 26 Dec – Sun 27 Dec · 2 days");
		expect(requestDates(groups[1])).toBe("Sat 5 Dec · half day");
	});
});

describe("months and birthdays", () => {
	it("steps months across the year", () => {
		expect(shiftMonth("2026-12", 1)).toBe("2027-01");
		expect(shiftMonth("2027-01", -1)).toBe("2026-12");
	});
	it("counts days to the next birthday and the age", () => {
		expect(birthdayIn("1999-12-13", "2026-12-12")).toBe(1);
		expect(birthdayIn("1999-12-12", "2026-12-12")).toBe(0);
		expect(birthdayIn("1999-01-02", "2026-12-31")).toBe(2);
		expect(birthdayIn(null)).toBeNull();
		expect(ageOn("1999-12-13", "2026-12-12")).toBe(26);
	});
});

describe("upgradePermissions", () => {
	it("turns the old Employees pages into /employees for admins and drops them for staff", () => {
		const out = upgradePermissions({
			admin: ["/orders", "/employee-management", "/delivery-trips", "/trip-summary"],
			staff: ["/orders", "/trip-summary", "/employees", "/cash"],
		});
		expect(out).toEqual({ admin: ["/orders", "/employees", "/cash", "/order-requests"], staff: ["/orders"] });
	});
});
