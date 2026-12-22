import { describe, expect, it } from "vitest";
import { cardOf, needsAdmin, tileOf } from "../requestLogic";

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

describe("cardOf (Order requests cards, mockup B1)", () => {
	const now = new Date("2026-12-23T07:00:00Z");
	const base = { status: "approval_wait", fulfilment: "pickup", asks: [], stage_at: "2026-12-23T06:56:00Z", fee_done: null, quote: { total: 89 } };
	it("puts approve and slip in Your move, paying in With the customer, ended last", () => {
		expect(cardOf(base, now).section).toBe("move");
		expect(cardOf({ ...base, status: "slip_wait" }, now).section).toBe("move");
		expect(cardOf({ ...base, status: "pay_wait" }, now).section).toBe("customer");
		expect(cardOf({ ...base, status: "cancelled" }, now).section).toBe("ended");
	});
	it("approve waits for the count; a delivery without a fee asks for one", () => {
		const counting = cardOf({ ...base, count_with: "staff", count_at: "2026-12-23T06:59:19Z", asks: [{ answer: null }] }, now);
		expect(counting.chips[0]).toEqual({ icon: "count", text: "Staff counting 0:41", tone: "" });
		expect(counting.primary).toEqual({ label: "Approve", route: "approve", off: true });
		const fee = cardOf({ ...base, fulfilment: "delivery", fee_done: false }, now);
		expect(fee.chips).toEqual([{ icon: "count", text: "Stock", tone: "ok" }, { icon: "bike", text: "Fee needed", tone: "need" }]);
		expect(fee.primary).toEqual({ label: "Set fee", open: true });
		expect(cardOf({ ...base, fulfilment: "delivery", fee_done: true, fee: 20 }, now).chips[1]).toEqual({ icon: "bike", text: "Fee ฿20", tone: "ok" });
	});
	it("slip: View slip and Paid; paying: minutes left and one Remind", () => {
		const slip = cardOf({ ...base, status: "slip_wait", pay: "promptpay" }, now);
		expect(slip.chips).toEqual([{ icon: "slip", text: "PromptPay slip in", tone: "ok" }]);
		expect([slip.secondary, slip.primary]).toEqual(["View slip", { label: "Paid", route: "paid" }]);
		const paying = cardOf({ ...base, status: "pay_wait", stage_at: "2026-12-23T06:57:00Z" }, now);
		expect(paying.stage).toBe("Paying · 27m left");
		expect(paying.primary).toEqual({ label: "Remind", route: "remind", off: false });
		expect(cardOf({ ...base, status: "pay_wait", nudged_at: "2026-12-23T06:58:00Z" }, now).primary).toEqual({ label: "Reminded", route: "remind", off: true });
	});
	it("says when it came in and if the customer asked to hurry", () => {
		expect(cardOf(base, now).when).toBe("4m ago");
		expect(cardOf({ ...base, reminded_at: "2026-12-23T06:58:00Z" }, now).when).toBe("4m ago · reminded");
	});
});
