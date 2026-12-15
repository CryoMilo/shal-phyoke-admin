import { expenseBreakdown } from "./expenseLogic";
import { isCoinBuy } from "./cashNotes";
import { startOfMonth, endOfMonth } from "date-fns";
import { DEFAULT_OPENING_DAYS } from "../constants";

// Helper functions
const getSafeNumber = (value) => parseFloat(value) || 0;

export const calculateDailyOverheadCost = (monthlyOverheads, selectedDate, openingDays = DEFAULT_OPENING_DAYS) => {
	if (!monthlyOverheads || monthlyOverheads.length === 0) return 0;

	// Check if selectedDate is an open day
	const dayOfWeek = selectedDate.getDay();
	if (!openingDays.includes(dayOfWeek)) {
		return 0; // Closed day, overhead is 0
	}

	const monthStart = startOfMonth(selectedDate);
	const monthEnd = endOfMonth(selectedDate);

	// Count number of open days in the month
	let openDaysCount = 0;
	const currentDate = new Date(monthStart);
	while (currentDate <= monthEnd) {
		if (openingDays.includes(currentDate.getDay())) {
			openDaysCount++;
		}
		currentDate.setDate(currentDate.getDate() + 1);
	}

	// Calculate total overheads for the month (both paid and pending)
	const totalOverheads = monthlyOverheads.reduce((sum, overhead) => {
		return sum + getSafeNumber(overhead.amount);
	}, 0);

	// Return daily portion
	return openDaysCount > 0 ? totalOverheads / openDaysCount : 0;
};

// salesByItem: rows of the sales_by_item RPC, one per (menu_item_id, kind).
export const processSalesData = (orders, salesByItem, dateStr) => {
	// Filter completed orders (only completed orders count towards sales income, items sold, and traffic)
	const completedOrders = orders.filter((o) => o.pos_order_status === "completed");
	// A refund is a cancelled order whose payment was refunded (Phase 3 statuses).
	const refundedOrders = orders.filter((o) => o.payment_status === "refunded");
	const cancelledOrders = orders.filter(
		(o) => o.pos_order_status === "cancelled" && o.payment_status !== "refunded" && !o.combined_into
	);

	const cancelledCount = cancelledOrders.length;
	const refundedCount = refundedOrders.length;
	const cancelledAmount = cancelledOrders.reduce((sum, o) => sum + getSafeNumber(o.total_amount), 0);
	const refundedAmount = refundedOrders.reduce((sum, o) => sum + getSafeNumber(o.total_amount), 0);

	// totalIncome should be (total_amount - delivery_fee) for completed orders
	const totalIncome = completedOrders.reduce(
		(sum, o) =>
			sum + (getSafeNumber(o.total_amount) - getSafeNumber(o.delivery_fee)),
		0
	);
	const totalDeliveryFees = completedOrders.reduce(
		(sum, o) => sum + getSafeNumber(o.delivery_fee),
		0
	);
	const totalOrders = completedOrders.length;
	// Dishes sold: item lines only (extras and combo members are not dishes on their own).
	const totalItems = salesByItem
		.filter((r) => r.kind === "item")
		.reduce((sum, r) => sum + Number(r.quantity_sold), 0);

	const cashSales = completedOrders
		.filter((o) => o.payment_method?.toLowerCase() === "cash")
		.reduce(
			(sum, o) =>
				sum + (getSafeNumber(o.total_amount) - getSafeNumber(o.delivery_fee)),
			0
		);

	const qrSales = totalIncome - cashSales;
	const avgOrderValue = totalOrders > 0 ? totalIncome / totalOrders : 0;

	const allItemsTotalQty = salesByItem.reduce((sum, r) => sum + Number(r.quantity_sold), 0);
	const itemDetailsList = salesByItem
		.map((r) => {
			const qty = Number(r.quantity_sold);
			const gross = getSafeNumber(r.gross);
			return {
				menu_item_id: r.menu_item_id,
				kind: r.kind,
				item_name: r.name_burmese,
				item_english_name: r.name_english,
				category: r.category,
				quantity_sold: qty,
				total_revenue: gross,
				net_revenue: getSafeNumber(r.net),
				avg_price: qty > 0 ? gross / qty : 0,
				percentage: allItemsTotalQty > 0 ? (qty / allItemsTotalQty) * 100 : 0,
				sale_date: dateStr,
			};
		})
		.sort((a, b) => b.quantity_sold - a.quantity_sold);

	const topSellingItems = itemDetailsList.slice(0, 8).map((i) => ({
		name: i.item_name,
		value: i.quantity_sold,
		percentage: i.percentage,
	}));

	// Process hourly traffic (Bangkok Time UTC+7) for completed orders
	const hourlyMap = {};
	for (let h = 0; h < 24; h++) {
		const hourLabel = `${h.toString().padStart(2, "0")}:00`;
		hourlyMap[hourLabel] = { hour: hourLabel, orders: 0, revenue: 0 };
	}

	completedOrders.forEach((o) => {
		if (o.created_at) {
			const dateObj = new Date(o.created_at);
			// Convert to Bangkok hour (UTC+7)
			const bangkokHour = (dateObj.getUTCHours() + 7) % 24;
			const hourLabel = `${bangkokHour.toString().padStart(2, "0")}:00`;
			const amount = getSafeNumber(o.total_amount) - getSafeNumber(o.delivery_fee);
			hourlyMap[hourLabel].orders += 1;
			hourlyMap[hourLabel].revenue += amount;
		}
	});

	const hourlyTraffic = Object.values(hourlyMap);

	return {
		totalIncome,
		totalDeliveryFees,
		cashSales,
		qrSales,
		totalOrders,
		totalItems,
		avgOrderValue,
		itemDetailsList,
		topSellingItems,
		hourlyTraffic,
		cancelledCount,
		cancelledAmount,
		refundedCount,
		refundedAmount,
	};
};

export const processDailyExpenses = (allExpenses) => {
	// Coin buys aren't spending: the money is still in the shop, as coins.
	const dailyExpenses = allExpenses.filter((e) => !isCoinBuy(e));
	const totalDailyExpenses = dailyExpenses.reduce(
		(sum, expense) => sum + getSafeNumber(expense.amount),
		0
	);

	// By what it was for: the top 5 names, then Other.
	const dailyExpenseByCategory = expenseBreakdown(dailyExpenses);

	const expenseByPaidBy = dailyExpenses.reduce((acc, expense) => {
		const paidBy = expense.paid_by || "cash_drawer";
		if (!acc[paidBy]) acc[paidBy] = 0;
		acc[paidBy] += getSafeNumber(expense.amount);
		return acc;
	}, {});

	return {
		totalDailyExpenses,
		dailyExpenseByCategory,
		expenseByPaidBy,
	};
};

export const processMonthlyOverheads = (monthlyOverheads, selectedDate, openingDays = DEFAULT_OPENING_DAYS) => {
	const totalMonthlyOverheads = monthlyOverheads.reduce(
		(sum, overhead) => sum + getSafeNumber(overhead.amount),
		0
	);

	// Calculate paid vs pending overheads
	const paidOverheads = monthlyOverheads
		.filter((o) => o.paid_date)
		.reduce((sum, o) => sum + getSafeNumber(o.amount), 0);

	const pendingOverheads = totalMonthlyOverheads - paidOverheads;

	// Find overdue overheads
	const now = new Date();
	const overdueOverheads = monthlyOverheads
		.filter((o) => !o.paid_date && o.due_date && new Date(o.due_date) < now)
		.reduce((sum, o) => sum + getSafeNumber(o.amount), 0);

	// Categorize monthly overheads using new categories
	const monthlyOverheadByCategory = monthlyOverheads.reduce((acc, overhead) => {
		const category = overhead.category || "other";
		if (!acc[category]) acc[category] = 0;
		acc[category] += getSafeNumber(overhead.amount);
		return acc;
	}, {});

	// Calculate daily portion for dashboard
	const dailyOverheadCost = calculateDailyOverheadCost(
		monthlyOverheads,
		selectedDate,
		openingDays
	);

	return {
		totalMonthlyOverheads,
		paidOverheads,
		pendingOverheads,
		overdueOverheads,
		monthlyOverheadByCategory,
		dailyOverheadCost, // This is what shows in dashboard
	};
};

export const processDashboardData = (
	orders,
	salesByItem,
	dailyExpenses,
	monthlyOverheads,
	selectedDate,
	dateStr,
	openingDays = DEFAULT_OPENING_DAYS
) => {
	// Process each section
	const salesData = processSalesData(orders, salesByItem, dateStr);
	const expensesData = processDailyExpenses(dailyExpenses);
	const overheadsData = processMonthlyOverheads(monthlyOverheads, selectedDate, openingDays);

	// Calculate totals
	const totalExpenses =
		expensesData.totalDailyExpenses + overheadsData.dailyOverheadCost;
	const netProfit = salesData.totalIncome - totalExpenses;
	const profitMargin =
		salesData.totalIncome > 0 ? (netProfit / salesData.totalIncome) * 100 : 0;

	// Daily profit (income - daily expenses)
	const dailyProfit = salesData.totalIncome - expensesData.totalDailyExpenses;

	// Calculate ratios
	const expenseToIncomeRatio =
		salesData.totalIncome > 0
			? (totalExpenses / salesData.totalIncome) * 100
			: 0;

	const dailyExpenseToIncomeRatio =
		salesData.totalIncome > 0
			? (expensesData.totalDailyExpenses / salesData.totalIncome) * 100
			: 0;

	const overheadToIncomeRatio =
		salesData.totalIncome > 0
			? (overheadsData.dailyOverheadCost / salesData.totalIncome) * 100
			: 0;

	// Return complete dashboard data
	return {
		// Sales Data
		dailySales: salesData.topSellingItems,
		hourlyTraffic: salesData.hourlyTraffic,
		totalIncome: salesData.totalIncome,
		totalDeliveryFees: salesData.totalDeliveryFees,
		cashSales: salesData.cashSales,
		qrSales: salesData.qrSales,
		totalOrders: salesData.totalOrders,
		totalItems: salesData.totalItems,
		avgOrderValue: salesData.avgOrderValue,
		itemDetailsList: salesData.itemDetailsList,
		cancelledCount: salesData.cancelledCount,
		cancelledAmount: salesData.cancelledAmount,
		refundedCount: salesData.refundedCount,
		refundedAmount: salesData.refundedAmount,

		// Expense Data (DAILY ONLY in dashboard)
		totalDailyExpenses: expensesData.totalDailyExpenses,
		totalExpenses, // This includes daily portion of overheads

		// Overhead Data (for separate display)
		totalMonthlyOverheads: overheadsData.totalMonthlyOverheads,
		paidOverheads: overheadsData.paidOverheads,
		pendingOverheads: overheadsData.pendingOverheads,
		overdueOverheads: overheadsData.overdueOverheads,
		dailyOverheadCost: overheadsData.dailyOverheadCost, // This goes to dashboard

		// Breakdowns
		dailyExpenseByCategory: expensesData.dailyExpenseByCategory,
		monthlyOverheadByCategory: overheadsData.monthlyOverheadByCategory,
		expenseByPaidBy: expensesData.expenseByPaidBy,

		// Profit Data
		netProfit,
		dailyProfit,
		profitMargin,

		// Ratios
		expenseToIncomeRatio,
		dailyExpenseToIncomeRatio,
		overheadToIncomeRatio,

		// Raw Data for Components
		dailyExpenses: dailyExpenses || [],
		monthlyOverheads: monthlyOverheads || [],

		// Time Context
		date: dateStr,
	};
};
