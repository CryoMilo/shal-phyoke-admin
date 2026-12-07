import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

import { supabase } from "../../services/supabase";
import * as trips from "../trips";

const ok = (data = null) => supabase.rpc.mockResolvedValue({ data, error: null });

describe("api/trips", () => {
	beforeEach(() => vi.clearAllMocks());

	it("refuses a staff trip without a staff member or orders, before calling the server", async () => {
		await expect(trips.recordStaffTrip({ employeeId: "", orderIds: ["o1"] })).rejects.toThrow(
			"Please select a staff member and at least one order"
		);
		await expect(trips.recordStaffTrip({ employeeId: "e", orderIds: [] })).rejects.toThrow();
		expect(supabase.rpc).not.toHaveBeenCalled();
	});

	it("records a staff trip with create_staff_trip and returns the trip id", async () => {
		ok("trip-1");
		expect(await trips.recordStaffTrip({ employeeId: "emp-1", orderIds: ["o1", "o2"], tripFee: 25, notes: "x" })).toBe("trip-1");
		expect(supabase.rpc).toHaveBeenCalledWith("create_staff_trip", {
			p_employee_id: "emp-1", p_order_ids: ["o1", "o2"], p_trip_fee: 25, p_notes: "x",
		});
		expect(supabase.from).not.toHaveBeenCalled(); // the RPC writes the orders, never the client
	});

	it("marks and unmarks Bolt, deletes, transfers and resets with their functions", async () => {
		ok();
		await trips.recordBoltDelivery({ orderIds: ["o1"] });
		expect(supabase.rpc).toHaveBeenLastCalledWith("mark_bolt", { p_order_ids: ["o1"] });
		await trips.unmarkBoltDelivery("o1");
		expect(supabase.rpc).toHaveBeenLastCalledWith("unmark_bolt", { p_order_id: "o1" });
		await trips.deleteTrip("trip-1");
		expect(supabase.rpc).toHaveBeenLastCalledWith("delete_trip", { p_trip_id: "trip-1" });
		await trips.transferTrip("trip-1", "emp-2");
		expect(supabase.rpc).toHaveBeenLastCalledWith("transfer_trip", { p_trip_id: "trip-1", p_employee_id: "emp-2" });
		await trips.resetAllTrips();
		expect(supabase.rpc).toHaveBeenLastCalledWith("reset_all_trips", undefined);
	});

	it("refuses a transfer without a trip or a staff member", async () => {
		await expect(trips.transferTrip("", "emp-2")).rejects.toThrow("Missing trip or staff information");
		await expect(trips.transferTrip("trip-1", "")).rejects.toThrow("Missing trip or staff information");
	});

	it("surfaces the server's refusal", async () => {
		supabase.rpc.mockResolvedValue({ data: null, error: { message: "order is not a delivery order" } });
		await expect(trips.recordStaffTrip({ employeeId: "e", orderIds: ["o1"] })).rejects.toMatchObject({
			name: "ApiError",
			message: "order is not a delivery order",
		});
	});
});
