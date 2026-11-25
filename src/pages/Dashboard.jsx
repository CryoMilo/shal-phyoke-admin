import { useState, useEffect, useMemo } from "react";
import { supabase } from "../services/supabase";
import {
	Download,
	RefreshCw,
	ChevronLeft,
	ChevronRight,
} from "lucide-react";

// Components
import { PageHeader } from "../components/common/PageHeader";
import { Loading } from "../components/common/Loading";
import {
	SummaryCards,
	PieChartCard,
	TrafficAnalyticsCard,
	PerformanceCard,
	ExpenseBreakdownCard,
	ItemDetailsModal,
} from "../components/dashboard";

import {
	formatDisplayDate,
	getBangkokDayRange,
	toBangkokDateString,
} from "../utils/dateUtils";
import { processDashboardData } from "../utils/processData"; // Import the refactored function
import { showToast } from "../utils/toastUtils";
import useStaffAccessStore from "../stores/staffAccessStore";
import ShalPhyokeDatePicker from "../components/common/ShalPhyokeDatePicker";

export const Dashboard = () => {
	const { openingDays, fetchPermissions: fetchStaffSettings } = useStaffAccessStore();
	const [salesData, setSalesData] = useState({
		dailySales: [],
		totalIncome: 0,
		totalDailyExpenses: 0,
		totalMonthlyOverheads: 0,
		dailyOverheadCost: 0,
		cashSales: 0,
		qrSales: 0,
		totalOrders: 0,
		totalItems: 0,
		avgOrderValue: 0,
		dailyExpenseByCategory: {},
		monthlyOverheadByCategory: {},
		expenseByPaidBy: {},
		dailyCash: {},
		cashVariance: 0,
		netProfit: 0,
		dailyProfit: 0,
		profitMargin: 0,
		expenseToIncomeRatio: 0,
		dailyExpenseToIncomeRatio: 0,
		overheadToIncomeRatio: 0,
		dailyExpenses: [],
		monthlyOverheads: [],
		date: "",
	});

	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [showItemDetails, setShowItemDetails] = useState(false);
	const [itemDetails, setItemDetails] = useState([]);
	const [selectedDate, setSelectedDate] = useState(new Date());

	// Constants for navigation logic
	const today = new Date();
	const yesterday = new Date();
	yesterday.setDate(yesterday.getDate() - 1);

	// Derived state: Is the selected date "Today" in Bangkok?
	const isTodaySelected = useMemo(
		() => toBangkokDateString(selectedDate) === toBangkokDateString(today),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[selectedDate]
	);

	useEffect(() => {
		fetchStaffSettings();
	}, [fetchStaffSettings]);

	useEffect(() => {
		fetchDashboardData();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectedDate, openingDays]);

	const fetchDashboardData = async (isRefresh = false) => {
		try {
			isRefresh ? setRefreshing(true) : setLoading(true);

			const bangkokDateStr = toBangkokDateString(selectedDate);
			const { start, end } = getBangkokDayRange(selectedDate);

			// 1. Fetch orders using exact UTC window (completed, cancelled, refunded)
			const { data: orders, error: ordersError } = await supabase
				.from("orders")
				.select("id, created_at, total_amount, delivery_fee, payment_method, pos_order_status, order_items")
				.in("pos_order_status", ["completed", "cancelled", "refunded"])
				.gte("created_at", start)
				.lte("created_at", end);

			if (ordersError) {
				console.error("Error fetching orders:", ordersError);
				throw ordersError;
			}

			// 2. Fetch aggregated sales from monthly_sales table
			const { data: aggregatedSales, error: salesError } = await supabase
				.from("monthly_sales")
				.select(
					`
          menu_item_id,
          menu_item_name_burmese,
          menu_item_name_english,
          menu_item_category,
          menu_item_price,
          quantity_sold,
          total_revenue,
          order_id,
          payment_method
        `
				)
				.eq("sale_date", bangkokDateStr);

			if (salesError) {
				console.error("Error fetching aggregated sales:", salesError);
				throw salesError;
			}

			// 3. Fetch daily expenses for the selected date
			const { data: dailyExpenses, error: expensesError } = await supabase
				.from("daily_expenses")
				.select("id, amount, category, paid_by, notes")
				.eq("date", bangkokDateStr);

			if (expensesError) {
				console.error("Error fetching daily expenses:", expensesError);
			}

			// 4. Fetch daily cash record
			const { data: dailyCash, error: cashError } = await supabase
				.from("daily_cash")
				.select("opening_balance, cash_collected, cash_deposited, notes")
				.eq("date", bangkokDateStr)
				.maybeSingle();

			if (cashError) {
				console.error("Error fetching daily cash:", cashError);
			}

			// 5. Fetch monthly overheads for current month
			const currentMonthStart = new Date(selectedDate);
			currentMonthStart.setDate(1);
			const currentMonthStr = toBangkokDateString(currentMonthStart);

			const { data: monthlyOverheads, error: overheadsError } = await supabase
				.from("monthly_overheads")
				.select(
					"id, amount, category, description, due_date, paid_date, is_recurring, notes"
				)
				.eq("month", currentMonthStr)
				.order("due_date", { ascending: true });

			if (overheadsError) {
				console.error("Error fetching monthly overheads:", overheadsError);
			}

			// Process all data using the refactored function
			const dashboardData = processDashboardData(
				orders || [],
				aggregatedSales || [],
				dailyExpenses || [],
				dailyCash || {},
				monthlyOverheads || [],
				selectedDate, // Pass selectedDate for daily overhead calculation
				bangkokDateStr,
				openingDays
			);

			setSalesData(dashboardData);
			setItemDetails(dashboardData.itemDetailsList);
		} catch (error) {
			console.error("Dashboard Fetch Error:", error);
			showToast.error("Failed to load dashboard data. Please refresh.");
			// Set default data on error
			setSalesData({
				dailySales: [],
				totalIncome: 0,
				totalDailyExpenses: 0,
				totalMonthlyOverheads: 0,
				dailyOverheadCost: 0,
				cashSales: 0,
				qrSales: 0,
				totalOrders: 0,
				totalItems: 0,
				avgOrderValue: 0,
				dailyExpenseByCategory: {},
				monthlyOverheadByCategory: {},
				expenseByPaidBy: {},
				dailyCash: {},
				cashVariance: 0,
				netProfit: 0,
				dailyProfit: 0,
				profitMargin: 0,
				expenseToIncomeRatio: 0,
				dailyExpenseToIncomeRatio: 0,
				overheadToIncomeRatio: 0,
				dailyExpenses: [],
				monthlyOverheads: [],
				date: toBangkokDateString(selectedDate),
			});
			setItemDetails([]);
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	};

	const exportToCSV = () => {
		const headers = [
			"Date",
			"Item (MM)",
			"Item (EN)",
			"Category",
			"Price",
			"Qty",
			"Revenue",
			"Avg Price",
			"Orders",
			"Cash",
			"QR",
			"%",
		];

		const csvRows = [
			headers.join(","),
			...itemDetails.map((i) =>
				[
					`"${i.sale_date}"`,
					`"${i.item_name}"`,
					`"${i.item_english_name}"`,
					`"${i.category}"`,
					i.price,
					i.quantity_sold,
					i.total_revenue,
					i.avg_price.toFixed(2),
					i.order_count,
					i.cash_orders,
					i.qr_orders,
					i.percentage.toFixed(1),
				].join(",")
			),
		];

		// Add expense summary
		if (salesData.totalDailyExpenses > 0 || salesData.dailyOverheadCost > 0) {
			csvRows.push("");
			csvRows.push("Expense Summary");
			csvRows.push(["Type", "Amount"].join(","));
			csvRows.push(
				["Daily Expenses", salesData.totalDailyExpenses.toFixed(2)].join(",")
			);
			csvRows.push(
				[
					"Overhead Cost (Today's portion)",
					salesData.dailyOverheadCost.toFixed(2),
				].join(",")
			);
			csvRows.push(
				[
					"Total Expenses",
					(salesData.totalDailyExpenses + salesData.dailyOverheadCost).toFixed(
						2
					),
				].join(",")
			);
			csvRows.push(["Net Profit", salesData.netProfit.toFixed(2)].join(","));
			csvRows.push(
				["Profit Margin", `${salesData.profitMargin.toFixed(1)}%`].join(",")
			);
		}

		const blob = new Blob([csvRows.join("\n")], {
			type: "text/csv;charset=utf-8;",
		});
		const link = document.createElement("a");
		link.href = URL.createObjectURL(blob);
		link.download = `dashboard_${toBangkokDateString(selectedDate)}.csv`;
		link.click();
	};

	const handleDateChange = (offset) => {
		const newDate = new Date(selectedDate);
		newDate.setDate(newDate.getDate() + offset);
		if (newDate > today) return;
		setSelectedDate(newDate);
	};

	if (loading) return <Loading message="Syncing with Bangkok data..." />;

	return (
		<div className="space-y-4 sm:space-y-6 pb-20 max-w-6xl mx-auto">
			<PageHeader
				title="Dashboard Analytics"
				description={
					<div className="flex flex-wrap items-center gap-2">
						<span>{formatDisplayDate(selectedDate)}</span>
						{!isTodaySelected && (
							<span className="badge badge-sm badge-warning font-semibold">
								Historical View
							</span>
						)}
					</div>
				}
				className="mb-2 sm:mb-4"
				buttons={[
					{
						label: "Refresh",
						icon: RefreshCw,
						onClick: () => fetchDashboardData(true),
						variant: "outline",
						loading: refreshing,
					},
					{
						label: "Export Report",
						icon: Download,
						onClick: () => setShowItemDetails(true),
						variant: "primary",
					},
				]}
			/>

			{/* Mobile-first Date Navigation */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-base-200 border border-base-300 rounded-2xl p-3 sm:p-4">
				<div className="flex items-center justify-between sm:justify-start gap-2">
					<button
						type="button"
						className="btn btn-ghost btn-sm btn-square bg-base-100 border border-base-300 rounded-lg min-h-9 min-w-9"
						onClick={() => handleDateChange(-1)}
						aria-label="Previous day"
						title="Previous day">
						<ChevronLeft size={16} />
					</button>
					<ShalPhyokeDatePicker
						value={selectedDate}
						maxDate={today}
						onChange={setSelectedDate}
						className="flex-1 sm:w-48"
					/>
					<button
						type="button"
						className="btn btn-ghost btn-sm btn-square bg-base-100 border border-base-300 rounded-lg min-h-9 min-w-9"
						onClick={() => handleDateChange(1)}
						disabled={isTodaySelected}
						aria-label="Next day"
						title="Next day">
						<ChevronRight size={16} />
					</button>
				</div>

				<div className="grid grid-cols-2 sm:inline-flex gap-1.5 bg-base-100 p-1 rounded-lg border border-base-300">
					<button
						type="button"
						className={`btn btn-sm rounded-lg font-semibold border-0 ${
							toBangkokDateString(selectedDate) === toBangkokDateString(yesterday)
								? "bg-primary text-primary-content hover:bg-primary"
								: "btn-ghost text-base-content/70"
						}`}
						onClick={() => setSelectedDate(yesterday)}>
						Yesterday
					</button>
					<button
						type="button"
						className={`btn btn-sm rounded-lg font-semibold border-0 ${
							isTodaySelected
								? "bg-primary text-primary-content hover:bg-primary"
								: "btn-ghost text-base-content/70"
						}`}
						onClick={() => setSelectedDate(today)}>
						Today
					</button>
				</div>
			</div>

			<SummaryCards salesData={salesData} />

			<div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
				<PieChartCard
					dailySales={salesData.dailySales}
					totalItems={salesData.totalItems}
					onChartClick={() => setShowItemDetails(true)}
					date={selectedDate}
				/>
				<TrafficAnalyticsCard hourlyTraffic={salesData.hourlyTraffic} />
			</div>

			<PerformanceCard salesData={salesData} />

			<ExpenseBreakdownCard salesData={salesData} />

			<ItemDetailsModal
				isOpen={showItemDetails}
				onClose={() => setShowItemDetails(false)}
				itemDetails={itemDetails}
				date={selectedDate}
				onExportCSV={exportToCSV}
			/>
		</div>
	);
};

export default Dashboard;
