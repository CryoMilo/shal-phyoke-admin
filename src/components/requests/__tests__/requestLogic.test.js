import { describe, expect, it } from "vitest";
import { needsAdmin, tileOf } from "../requestLogic";

const now = new Date("2026-12-22T07:10:00Z");
const r = (status, extra = {}) => ({ status, stage_at: "2026-12-22T07:06:30Z", reminded_at: null, ...extra });

describe("tileOf", () => {
	it("colours by whose move it is", () => {
		expect(tileOf(r("approval_wait"), now)).toMatchObject({ tone: "act", badge: "To approve" });
		expect(tileOf(r("slip_wait"), now)).toMatchObject({ tone: "slip", badge: "Slip to check" });
		expect(tileOf(r("pay_wait"), now)).toMatchObject({ tone: "wait", badge: "Paying · 27m" });
		expect(tileOf(r("expired"), now)).toMatchObject({ tone: "done", badge: "Expired" });
		expect(tileOf(r("cancelled", { cancelled_by: "customer" }), now)).toMatchObject({ tone: "done", badge: "Cancelled by customer" });
	});
	it("minutes in the current stage, whole", () => expect(tileOf(r("approval_wait"), now).minutes).toBe(3));
	it("a bell when the customer reminded the shop in this stage", () => {
		expect(tileOf(r("approval_wait", { reminded_at: "2026-12-22T07:08:00Z" }), now).reminded).toBe(true);
		expect(tileOf(r("approval_wait", { reminded_at: "2026-12-22T07:00:00Z" }), now).reminded).toBe(false);
	});
});

describe("needsAdmin", () => {
	it("counts the requests that wait on an admin: to approve and slips to check", () =>
		expect(needsAdmin([r("approval_wait"), r("slip_wait"), r("pay_wait"), r("cancelled")])).toBe(2));
});
