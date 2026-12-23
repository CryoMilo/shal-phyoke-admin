import { describe, it, expect } from "vitest";
import { trackView } from "../steps";

const base = { state: "open", order_type: "delivery", status: "pending", payment_status: "unpaid", total_amount: 262, provider: null };
const keys = (v) => v.steps.map((s) => `${s.key}:${s.state}`);

describe("trackView", () => {
	it("delivery cooking: Cooking now, then Packed, On the way and Delivered; no payment step yet", () => {
		const v = trackView(base);
		expect(v.hero).toBe("cooking");
		expect(keys(v)).toEqual(["cooking:now", "packed:todo", "on_the_way:todo", "delivered:todo"]);
	});

	it("delivery ready: waiting for the rider, Pay step while unpaid", () => {
		const v = trackView({ ...base, status: "ready" });
		expect(v.hero).toBe("packed");
		expect(keys(v)).toEqual(["cooking:done", "packed:now", "on_the_way:todo", "pay:todo", "delivered:todo"]);
	});

	it("out for delivery and unpaid: a Pay step with the amount joins", () => {
		const v = trackView({ ...base, status: "out_for_delivery" });
		expect(v.hero).toBe("on_the_way");
		expect(keys(v)).toEqual(["cooking:done", "packed:done", "on_the_way:now", "pay:todo", "delivered:todo"]);
		expect(v.steps[3].amount).toBe(262);
	});

	it("out for delivery and paid: no Pay step", () => {
		expect(keys(trackView({ ...base, status: "out_for_delivery", payment_status: "paid" }))).not.toContain("pay:todo");
	});

	it("Grab/Bolt: the rider picked it up", () => {
		const v = trackView({ ...base, status: "out_for_delivery", provider: "bolt", payment_status: "paid" });
		expect(v.hero).toBe("picked_up");
		expect(keys(v)).toEqual(["cooking:done", "packed:done", "picked_up:now", "delivered:todo"]);
	});

	it("delivered: everything done", () => {
		const v = trackView({ ...base, status: "completed", payment_status: "paid" });
		expect(v.hero).toBe("delivered");
		expect(v.steps.every((s) => s.state === "done")).toBe(true);
	});

	it("marked Delivered by staff (not yet completed): the same Delivered screen, with its time", () => {
		const v = trackView({ ...base, status: "out_for_delivery", delivered_at: "2026-12-11T10:00:00Z" });
		expect(v.hero).toBe("delivered");
		expect(v.steps.every((s) => s.state === "done")).toBe(true);
		expect(v.steps.at(-1).time).toBe("2026-12-11T10:00:00Z");
	});

	it("takeaway: Cooking → Ready → Pay → Collected", () => {
		const t = { ...base, order_type: "takeaway" };
		expect(keys(trackView(t))).toEqual(["cooking:now", "ready:todo", "collected:todo"]);
		const ready = trackView({ ...t, status: "ready" });
		expect(ready.hero).toBe("ready");
		expect(keys(ready)).toEqual(["cooking:done", "ready:now", "pay:todo", "collected:todo"]);
		expect(trackView({ ...t, status: "completed", payment_status: "paid" }).hero).toBe("collected");
	});

	it("pickup follows the takeaway steps", () => {
		const v = trackView({ ...base, order_type: "pickup", status: "ready" });
		expect(v.takeaway).toBe(true);
		expect(keys(v)).toEqual(["cooking:done", "ready:now", "pay:todo", "collected:todo"]);
	});

	it("the ride link names the app", () => {
		expect(trackView({ ...base, ride_link: "https://express.grab.com/x" }).rideApp).toBe("Grab");
		expect(trackView({ ...base, ride_link: "https://bolt.eu/s/x" }).rideApp).toBe("Bolt");
		expect(trackView({ ...base, ride_link: "https://other.example/x" }).rideApp).toBe("");
		expect(trackView(base).rideApp).toBe(null);
	});
});
