// components/dashboard/ExpenseBreakdownCard.jsx
import { TrendingDown, Calendar, AlertCircle } from "lucide-react";

export const ExpenseBreakdownCard = ({ salesData }) => {
	const todayOverheadCost = salesData.dailyOverheadCost || 0;
	const totalExpenses = salesData.totalDailyExpenses + todayOverheadCost;

	// Format expense categories for display
	const formatCategory = (category) => {
		const categories = {
			ingredients: "Ingredients",
			utilities: "Utilities",
			equipment: "Equipment",
			packaging: "Packaging",
			delivery: "Delivery",
			marketing: "Marketing",
			maintenance: "Maintenance",
			gas: "Gas",
			rent: "Rent",
			salaries: "Salaries",
			other: "Other",
		};
		return categories[category] || category;
	};

	return (
		<section className="bg-base-200 border border-base-300 rounded-2xl p-4 sm:p-5">
			<div className="flex flex-wrap items-center justify-between gap-2 mb-4">
				<h3 className="font-bold text-base sm:text-lg text-base-content">
					Expense Breakdown
				</h3>
				<span className="badge badge-error font-semibold tabular-nums">
					Total: ฿{totalExpenses.toFixed(2)}
				</span>
			</div>

			{/* Expense Distribution */}
			<div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
				{/* Daily Expenses */}
				<div className="bg-base-100 border border-base-300 rounded-xl p-3.5 sm:p-4">
					<div className="flex flex-wrap items-center justify-between gap-2 mb-3">
						<h4 className="font-semibold text-sm flex flex-wrap items-center gap-2 text-base-content">
							<TrendingDown className="w-4 h-4 text-error shrink-0" />
							<span>Daily Expenses</span>
							<span className="badge badge-sm bg-base-200 border-base-300 text-base-content font-semibold tabular-nums">
								฿{salesData.totalDailyExpenses.toFixed(2)}
							</span>
						</h4>
						<span className="text-xs text-base-content/60 tabular-nums">
							{salesData.dailyExpenses?.length || 0} items
						</span>
					</div>

					{salesData.dailyExpenses?.length > 0 ? (
						<div className="space-y-2.5">
							{Object.entries(salesData.dailyExpenseByCategory || {})
								.filter(([, amount]) => amount > 0)
								.slice(0, 3)
								.map(([category, amount]) => (
									<div key={category} className="space-y-1">
										<div className="flex justify-between text-sm">
											<span className="text-base-content/80">
												{formatCategory(category)}
											</span>
											<span className="font-medium text-base-content tabular-nums">
												฿{amount.toFixed(2)}
											</span>
										</div>
										<progress
											className="progress progress-error w-full"
											value={amount}
											max={salesData.totalDailyExpenses}
										/>
									</div>
								))}
						</div>
					) : (
						<p className="text-sm text-base-content/60 text-center py-4">
							No daily expenses recorded
						</p>
					)}
				</div>

				{/* Overhead Cost */}
				<div className="bg-base-100 border border-base-300 rounded-xl p-3.5 sm:p-4">
					<div className="flex flex-wrap items-center justify-between gap-2 mb-3">
						<h4 className="font-semibold text-sm flex flex-wrap items-center gap-2 text-base-content">
							<Calendar className="w-4 h-4 text-warning shrink-0" />
							<span>Overhead Cost (Today)</span>
							<span className="badge badge-sm badge-warning font-semibold tabular-nums">
								฿{todayOverheadCost.toFixed(2)}
							</span>
						</h4>
						<span className="text-xs text-base-content/60">
							{salesData.pendingOverheads > 0 ? "Pending" : "All paid"}
						</span>
					</div>

					{salesData.pendingOverheads > 0 ? (
						<div className="space-y-2 text-sm">
							<div className="flex justify-between">
								<span className="text-base-content/80">Daily Allocation</span>
								<span className="font-medium text-base-content tabular-nums">
									฿{todayOverheadCost.toFixed(2)}
								</span>
							</div>
							<div className="flex justify-between">
								<span className="text-base-content/80">Monthly Total</span>
								<span className="font-medium text-base-content tabular-nums">
									฿{salesData.totalMonthlyOverheads?.toFixed(2) || "0.00"}
								</span>
							</div>
							<div className="flex justify-between">
								<span className="text-base-content/80">Pending</span>
								<span className="font-medium text-warning tabular-nums">
									฿{salesData.pendingOverheads?.toFixed(2) || "0.00"}
								</span>
							</div>
							{salesData.overdueOverheads > 0 && (
								<div className="flex justify-between text-error pt-1 border-t border-base-300">
									<span className="flex items-center gap-1 font-medium">
										<AlertCircle className="w-3.5 h-3.5" />
										Overdue
									</span>
									<span className="font-semibold tabular-nums">
										฿{salesData.overdueOverheads?.toFixed(2) || "0.00"}
									</span>
								</div>
							)}
						</div>
					) : (
						<p className="text-sm text-base-content/60 text-center py-4">
							All monthly overheads are paid
						</p>
					)}
				</div>
			</div>
		</section>
	);
};
