import { describe, it, expect } from "vitest";
import {
	calculateDailyOverheadCost,
	processSalesData,
	processDailyExpenses,
	processMonthlyOverheads,
	processDashboardData,
} from "../processData";

describe("processData.js - Financial Calculations", () => {
	describe("calculateDailyOverheadCost", () => {
		it("returns 0 for empty overheads array", () => {
			const cost = calculateDailyOverheadCost([], new Date("2026-05-15"));
			expect(cost).toBe(0);
		});

		it("returns 0 for a closed day (e.g. Sunday when openingDays excludes 0)", () => {
			// May 10, 2026 is a Sunday (day 0)
			const sunday = new Date("2026-05-10T12:00:00Z");
			expect(sunday.getDay()).toBe(0);

			const overheads = [{ amount: 26000, category: "rent" }];
			const cost = calculateDailyOverheadCost(overheads, sunday, [1, 2, 3, 4, 5, 6]);
			expect(cost).toBe(0);
		});

		it("correctly prorates monthly overhead over the number of open days in the month", () => {
			// May 2026 has 31 days.
			// Sundays in May 2026: May 3, 10, 17, 24, 31 (5 Sundays).
			// Open days excluding Sunday: 31 - 5 = 26 open days.
			// Monday May 11, 2026 is an open day.
			const monday = new Date("2026-05-11T12:00:00Z");
			const overheads = [
				{ amount: 26000, category: "rent" },
				{ amount: 5200, category: "utilities" },
			];
			// Total overheads = 31200. Open days = 26. Daily = 31200 / 26 = 1200.
			const cost = calculateDailyOverheadCost(overheads, monday, [1, 2, 3, 4, 5, 6]);
			expect(cost).toBe(1200);
		});
	});

	describe("processSalesData", () => {
		it("deducts delivery fee from gross revenue and separates completed from cancelled/refunded", () => {
			const orders = [
				{
					id: "ord-1",
					pos_order_status: "completed",
					total_amount: 500,
					delivery_fee: 50,
					payment_method: "cash",
				},
				{
					id: "ord-2",
					pos_order_status: "completed",
					total_amount: 300,
					delivery_fee: 0,
					payment_method: "qr",
				},
				{
					id: "ord-3",
					pos_order_status: "cancelled",
					total_amount: 400,
					delivery_fee: 0,
				},
				{
					id: "ord-4",
					pos_order_status: "cancelled",
					payment_status: "refunded",
					total_amount: 150,
					delivery_fee: 0,
				},
				// Combined into another order: its money moved there, so it is no cancellation.
				{ id: "ord-5", pos_order_status: "cancelled", payment_status: "paid", combined_into: "ord-1", total_amount: 0, delivery_fee: 0 },
			];

			const salesByItem = [
				{ menu_item_id: "m1", name_burmese: "A", kind: "item", quantity_sold: 2, gross: 200, net: 200 },
				{ menu_item_id: "m2", name_burmese: "B", kind: "item", quantity_sold: 1, gross: 100, net: 100 },
			];
			const result = processSalesData(orders, salesByItem, "2026-05-11");

			// Completed order 1 income: 500 - 50 = 450
			// Completed order 2 income: 300 - 0 = 300
			// Total income: 750
			expect(result.totalIncome).toBe(750);
			expect(result.totalDeliveryFees).toBe(50);
			expect(result.totalOrders).toBe(2);
			expect(result.totalItems).toBe(3);
			expect(result.cashSales).toBe(450);
			expect(result.qrSales).toBe(300);
			expect(result.avgOrderValue).toBe(375); // 750 / 2

			// Inactive / Cancelled / Refunded stats
			expect(result.cancelledCount).toBe(1);
			expect(result.cancelledAmount).toBe(400);
			expect(result.refundedCount).toBe(1);
			expect(result.refundedAmount).toBe(150);
		});
	});

	describe("processSalesData item list (sales_by_item rows)", () => {
		const rows = [
			{ menu_item_id: "m1", name_burmese: "ခေါက်ဆွဲ", name_english: "Noodles", category: "noodles", kind: "item", quantity_sold: 3, gross: "180", net: "170" },
			{ menu_item_id: "x1", name_burmese: "ကြက်ဥ", name_english: "Egg", category: "extras", kind: "extra", quantity_sold: 2, gross: "20", net: "20" },
			{ menu_item_id: "m1", name_burmese: "ခေါက်ဆွဲ", name_english: "Noodles", category: "noodles", kind: "combo_member", quantity_sold: 1, gross: "0", net: "0" },
			{ menu_item_id: "m2", name_burmese: "လက်ဖက်", name_english: "Tea leaf", category: "salad", kind: "item", quantity_sold: 5, gross: "250", net: "240" },
		];

		it("counts items sold from item lines only", () => {
			expect(processSalesData([], rows, "2026-05-11").totalItems).toBe(8);
		});

		it("lists items and extras separately, top seller first, with gross and net", () => {
			const { itemDetailsList, topSellingItems } = processSalesData([], rows, "2026-05-11");
			expect(itemDetailsList[0]).toMatchObject({ item_name: "လက်ဖက်", quantity_sold: 5, total_revenue: 250, net_revenue: 240, avg_price: 50 });
			const noodles = itemDetailsList.find((i) => i.item_name === "ခေါက်ဆွဲ" && i.kind === "item");
			expect(noodles).toMatchObject({ quantity_sold: 3, total_revenue: 180, net_revenue: 170 });
			expect(itemDetailsList.find((i) => i.kind === "extra")).toMatchObject({ item_name: "ကြက်ဥ", quantity_sold: 2 });
			expect(itemDetailsList.find((i) => i.kind === "combo_member")).toMatchObject({ quantity_sold: 1, total_revenue: 0 });
			expect(topSellingItems[0]).toMatchObject({ name: "လက်ဖက်", value: 5 });
		});
	});

	describe("processDailyExpenses", () => {
		it("categorizes expenses and aggregates payment sources", () => {
			const dailyExpenses = [
				{ amount: 120, category: "food", paid_by: "cash_drawer" },
				{ amount: 80, category: "drinks", paid_by: "cash_drawer" },
				{ amount: 200, category: "food", paid_by: "bank" },
			];

			const result = processDailyExpenses(dailyExpenses);

			expect(result.totalDailyExpenses).toBe(400);
			expect(result.dailyExpenseByCategory.food).toBe(320);
			expect(result.dailyExpenseByCategory.drinks).toBe(80);
			expect(result.expenseByPaidBy.cash_drawer).toBe(200);
			expect(result.expenseByPaidBy.bank).toBe(200);
		});
	});

	describe("processMonthlyOverheads", () => {
		it("categorizes overheads and tracks paid vs pending amounts", () => {
			const monthlyOverheads = [
				{ amount: 15000, category: "rent", paid_date: "2026-05-01" },
				{ amount: 3000, category: "utilities", paid_date: null },
			];
			const monday = new Date("2026-05-11T12:00:00Z");

			const result = processMonthlyOverheads(monthlyOverheads, monday, [1, 2, 3, 4, 5, 6]);

			expect(result.totalMonthlyOverheads).toBe(18000);
			expect(result.paidOverheads).toBe(15000);
			expect(result.pendingOverheads).toBe(3000);
			expect(result.monthlyOverheadByCategory.rent).toBe(15000);
			expect(result.monthlyOverheadByCategory.utilities).toBe(3000);
		});
	});

	describe("processDashboardData", () => {
		it("accurately calculates net profit and profit margins", () => {
			const orders = [
				{
					id: "ord-1",
					pos_order_status: "completed",
					total_amount: 2000,
					delivery_fee: 0,
					payment_method: "cash",
				},
			];
			const dailyExpenses = [{ amount: 500, category: "food" }];
			const monthlyOverheads = [{ amount: 26000, category: "rent" }]; // 1000/day on open days
			const monday = new Date("2026-05-11T12:00:00Z");

			const result = processDashboardData(
				orders,
				[],
				dailyExpenses,
				monthlyOverheads,
				monday,
				"2026-05-11",
				[1, 2, 3, 4, 5, 6]
			);

			// Income: 2000
			// Daily Expenses: 500
			// Daily Overhead: 1000
			// Total Expenses: 1500
			// Net Profit: 2000 - 1500 = 500
			expect(result.totalIncome).toBe(2000);
			expect(result.totalDailyExpenses).toBe(500);
			expect(result.dailyOverheadCost).toBe(1000);
			expect(result.totalExpenses).toBe(1500);
			expect(result.netProfit).toBe(500);
			expect(result.profitMargin).toBe(25); // (500 / 2000) * 100
			expect(result.dailyProfit).toBe(1500); // 2000 - 500
		});
	});
});

describe("coin buys on the Dashboard", () => {
	it("are left out of the day's expenses", async () => {
		const { processDailyExpenses } = await import("../processData");
		const r = processDailyExpenses([
			{ description: "Gas", amount: 300, paid_by: "cash_drawer" },
			{ description: "Coins", amount: 200, paid_by: "cash_drawer" },
		]);
		expect(r.totalDailyExpenses).toBe(300);
		expect(Object.keys(r.dailyExpenseByCategory)).toEqual(["Gas"]);
	});
});
