import { useState, useMemo } from "react";
import { useDashboardData } from "../queries/dashboard";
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
	toBangkokDateString,
} from "../utils/dateUtils";
import { processDashboardData } from "../utils/processData"; // Import the refactored function
import { useStaffAccess } from "../queries/settings";
import { DEFAULT_OPENING_DAYS } from "../constants";
import ShalPhyokeDatePicker from "../components/common/ShalPhyokeDatePicker";

// Shown before the first answer and when the day can't be read.
const EMPTY_SALES = {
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
	netProfit: 0,
	dailyProfit: 0,
	profitMargin: 0,
	expenseToIncomeRatio: 0,
	dailyExpenseToIncomeRatio: 0,
	overheadToIncomeRatio: 0,
	dailyExpenses: [],
	monthlyOverheads: [],
	date: "",
};

export const Dashboard = () => {
	const openingDays = useStaffAccess().data?.openingDays ?? DEFAULT_OPENING_DAYS;

	const [showItemDetails, setShowItemDetails] = useState(false);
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

	const dashboard = useDashboardData(selectedDate);
	const loading = dashboard.isPending;
	const refreshing = dashboard.isFetching && !dashboard.isPending;
	const salesData = useMemo(() => {
		const raw = dashboard.data;
		if (!raw) return { ...EMPTY_SALES, date: toBangkokDateString(selectedDate) };
		return processDashboardData(
			raw.orders,
			raw.salesByItem,
			raw.expenses,
			raw.overheads,
			selectedDate, // for the day's share of the overheads
			toBangkokDateString(selectedDate),
			openingDays
		);
	}, [dashboard.data, selectedDate, openingDays]);
	const itemDetails = salesData.itemDetailsList ?? [];

	const exportToCSV = () => {
		const headers = [
			"Date",
			"Item (MM)",
			"Item (EN)",
			"Category",
			"Kind",
			"Qty",
			"Gross",
			"Net",
			"Avg Price",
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
					i.kind,
					i.quantity_sold,
					i.total_revenue,
					i.net_revenue,
					i.avg_price.toFixed(2),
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
		<div className="min-h-screen bg-base-100">
			<div className="container mx-auto p-4 max-w-6xl">
				<PageHeader
					title="Dashboard Analytics"
					description={
						<div className="flex items-center gap-2">
							<span>{formatDisplayDate(selectedDate)}</span>
							{!isTodaySelected && (
								<span className="hidden md:badge badge-sm badge-warning">
									Historical View
								</span>
							)}
						</div>
					}
					buttons={[
						{
							label: "Refresh",
							icon: RefreshCw,
							onClick: () => dashboard.refetch(),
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

				{/* Date Navigation */}
				<div className="mb-6 flex items-center justify-center md:justify-between bg-base-200 rounded-lg p-3">
					<div className="flex items-center gap-2">
						<button
							className="btn btn-circle btn-sm"
							onClick={() => handleDateChange(-1)}>
							<ChevronLeft size={16} />
						</button>
						<ShalPhyokeDatePicker
							value={selectedDate}
							maxDate={today}
							onChange={setSelectedDate}
							className="w-44"
						/>
						<button
							className="btn btn-circle btn-sm"
							onClick={() => handleDateChange(1)}
							disabled={isTodaySelected}>
							<ChevronRight size={16} />
						</button>
					</div>
					<div className="hidden md:flex gap-2">
						<button
							className={`btn btn-sm ${
								toBangkokDateString(selectedDate) === toBangkokDateString(yesterday)
									? "btn-primary"
									: "btn-ghost"
							}`}
							onClick={() => setSelectedDate(yesterday)}>
							Yesterday
						</button>
						<button
							className={`btn btn-sm ${
								isTodaySelected ? "btn-primary" : "btn-ghost"
							}`}
							onClick={() => setSelectedDate(today)}>
							Today
						</button>
					</div>
				</div>

				<SummaryCards salesData={salesData} />

				<div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
					<PieChartCard
						dailySales={salesData.dailySales}
						totalItems={salesData.totalItems}
						onChartClick={() => setShowItemDetails(true)}
						date={selectedDate}
					/>
					<TrafficAnalyticsCard hourlyTraffic={salesData.hourlyTraffic} />
				</div>

				<div className="mb-6">
					<PerformanceCard salesData={salesData} />
				</div>

				<ExpenseBreakdownCard salesData={salesData} />
			</div>

			{/* Date picker modal removed as inline datepicker is used */}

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
