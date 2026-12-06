import { describe, it, expect, beforeEach, vi } from "vitest";

// Mock toastUtils
vi.mock("../../utils/toastUtils", () => ({
	showToast: {
		success: vi.fn(),
		error: vi.fn(),
		info: vi.fn(),
		warning: vi.fn(),
	},
}));

// Mock Supabase service before importing store
vi.mock("../../services/supabase", () => ({
	supabase: {
		from: vi.fn(),
		rpc: vi.fn(),
	},
}));

import { supabase } from "../../services/supabase";
import useDeliveryTripStore from "../deliveryTripStore";

describe("deliveryTripStore", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		useDeliveryTripStore.setState({
			todayTrips: [],
			monthlyTrips: [],
			boltMonthlyOrders: [],
			loading: false,
		});
	});

	it("initializes with default empty lists", () => {
		const state = useDeliveryTripStore.getState();
		expect(state.todayTrips).toEqual([]);
		expect(state.monthlyTrips).toEqual([]);
		expect(state.boltMonthlyOrders).toEqual([]);
		expect(state.loading).toBe(false);
	});

	it("fails recordStaffTrip if employeeId or orderIds is missing", async () => {
		const result = await useDeliveryTripStore.getState().recordStaffTrip({
			employeeId: "",
			orderIds: [],
		});
		expect(result.success).toBe(false);
	});

	// The writes are the trip functions (Task 10): one call each, all-or-nothing on the server.
	const okRpc = (data = null) => {
		supabase.rpc.mockResolvedValue({ data, error: null });
		// fetchTodayTrips after a write
		const order = vi.fn().mockResolvedValue({ data: [], error: null });
		const chain = { select: vi.fn(() => chain), gte: vi.fn(() => chain), lte: vi.fn(() => chain), order };
		supabase.from.mockReturnValue(chain);
	};
	const noOrderWrites = () =>
		expect(supabase.from.mock.calls.filter(([t]) => t === "orders")).toHaveLength(0);

	it("records a staff trip with create_staff_trip", async () => {
		okRpc("trip-1");
		const res = await useDeliveryTripStore.getState().recordStaffTrip({ employeeId: "emp-1", orderIds: ["o1", "o2"], tripFee: 25, notes: "x" });
		expect(res).toEqual({ success: true, trip: { id: "trip-1" } });
		expect(supabase.rpc).toHaveBeenCalledWith("create_staff_trip", {
			p_employee_id: "emp-1", p_order_ids: ["o1", "o2"], p_trip_fee: 25, p_notes: "x",
		});
		noOrderWrites();
	});

	it("marks and unmarks Bolt with mark_bolt / unmark_bolt", async () => {
		okRpc();
		expect((await useDeliveryTripStore.getState().recordBoltDelivery({ orderIds: ["o1"] })).success).toBe(true);
		expect(supabase.rpc).toHaveBeenLastCalledWith("mark_bolt", { p_order_ids: ["o1"] });
		expect((await useDeliveryTripStore.getState().unmarkBoltDelivery("o1")).success).toBe(true);
		expect(supabase.rpc).toHaveBeenLastCalledWith("unmark_bolt", { p_order_id: "o1" });
		noOrderWrites();
	});

	it("deletes (and undoes) a trip with delete_trip and drops it from monthlyTrips", async () => {
		okRpc();
		useDeliveryTripStore.setState({ monthlyTrips: [{ id: "trip-1" }, { id: "trip-2" }] });
		expect((await useDeliveryTripStore.getState().deleteTrip("trip-1")).success).toBe(true);
		expect(supabase.rpc).toHaveBeenLastCalledWith("delete_trip", { p_trip_id: "trip-1" });
		expect(useDeliveryTripStore.getState().monthlyTrips).toEqual([{ id: "trip-2" }]);
		await useDeliveryTripStore.getState().undoTrip("trip-2");
		expect(supabase.rpc).toHaveBeenLastCalledWith("delete_trip", { p_trip_id: "trip-2" });
		noOrderWrites();
	});

	it("resets all trips with reset_all_trips", async () => {
		okRpc();
		useDeliveryTripStore.setState({ todayTrips: [{ id: "t" }], monthlyTrips: [{ id: "t" }] });
		expect((await useDeliveryTripStore.getState().resetAllTrips()).success).toBe(true);
		expect(supabase.rpc).toHaveBeenLastCalledWith("reset_all_trips");
		expect(useDeliveryTripStore.getState().todayTrips).toEqual([]);
		noOrderWrites();
	});

	it("reports a refused write and keeps going", async () => {
		supabase.rpc.mockResolvedValue({ data: null, error: { message: "order is not a delivery order" } });
		const res = await useDeliveryTripStore.getState().recordStaffTrip({ employeeId: "e", orderIds: ["o1"] });
		expect(res.success).toBe(false);
		expect(useDeliveryTripStore.getState().loading).toBe(false);
	});

	it("fails transferTrip if tripId or newEmployeeId is missing", async () => {
		const res1 = await useDeliveryTripStore.getState().transferTrip("", "emp-2");
		expect(res1.success).toBe(false);

		const res2 = await useDeliveryTripStore.getState().transferTrip("trip-1", "");
		expect(res2.success).toBe(false);
	});

	it("transfers a trip with transfer_trip", async () => {
		okRpc();
		expect((await useDeliveryTripStore.getState().transferTrip("trip-1", "emp-2")).success).toBe(true);
		expect(supabase.rpc).toHaveBeenLastCalledWith("transfer_trip", { p_trip_id: "trip-1", p_employee_id: "emp-2" });
	});
});
