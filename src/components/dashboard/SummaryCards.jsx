import { Calendar, BanknoteArrowUp, DollarSign, Receipt } from "lucide-react";

export const SummaryCards = ({ salesData }) => {
	// Today's overhead cost (daily portion of monthly overheads)
	const todayOverheadCost = salesData.dailyOverheadCost || 0;

	return (
		<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
			{/* Today's Income */}
			<div className="bg-base-200 border border-base-300 rounded-2xl p-4 sm:p-5">
				<div className="flex items-center gap-3.5">
					<div className="w-11 h-11 rounded-full bg-success/15 text-success flex items-center justify-center shrink-0">
						<DollarSign className="w-5 h-5" />
					</div>
					<div className="min-w-0">
						<h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
							Today&apos;s Income
						</h3>
						<p className="text-2xl font-bold text-base-content tabular-nums mt-0.5 truncate">
							฿{salesData.totalIncome.toFixed(2)}
						</p>
						<span className="text-xs text-base-content/60 tabular-nums">
							{salesData.totalItems} items sold
						</span>
					</div>
				</div>
			</div>

			{/* Today's Daily Expenses */}
			<div className="bg-base-200 border border-base-300 rounded-2xl p-4 sm:p-5">
				<div className="flex items-center gap-3.5">
					<div className="w-11 h-11 rounded-full bg-error/15 text-error flex items-center justify-center shrink-0">
						<Receipt className="w-5 h-5" />
					</div>
					<div className="min-w-0">
						<h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
							Daily Expenses
						</h3>
						<p className="text-2xl font-bold text-error tabular-nums mt-0.5 truncate">
							฿{salesData.totalDailyExpenses.toFixed(2)}
						</p>
						<div className="flex flex-wrap items-center gap-1.5 mt-0.5">
							<span className="badge badge-xs bg-base-100 border-base-300 text-base-content/80 tabular-nums">
								{salesData.dailyExpenses?.length || 0} items
							</span>
							<span className="text-xs text-base-content/60 tabular-nums">
								{salesData.totalIncome > 0
									? (
											(salesData.totalDailyExpenses / salesData.totalIncome) *
											100
									  ).toFixed(1) + "%"
									: "0%"}{" "}
								of income
							</span>
						</div>
					</div>
				</div>
			</div>

			{/* Today's Overhead Cost */}
			<div className="bg-base-200 border border-base-300 rounded-2xl p-4 sm:p-5">
				<div className="flex items-center gap-3.5">
					<div className="w-11 h-11 rounded-full bg-warning/15 text-warning flex items-center justify-center shrink-0">
						<Calendar className="w-5 h-5" />
					</div>
					<div className="min-w-0">
						<h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
							Overhead Cost
						</h3>
						<p className="text-2xl font-bold text-base-content tabular-nums mt-0.5 truncate">
							฿{todayOverheadCost.toFixed(2)}
						</p>
						<div className="flex items-center gap-1.5 text-xs text-base-content/60 mt-0.5">
							<span>Monthly:</span>
							<span className="font-semibold text-base-content/80 tabular-nums">
								฿{salesData.totalMonthlyOverheads?.toFixed(2) || "0.00"}
							</span>
						</div>
					</div>
				</div>
			</div>

			{/* Net Profit */}
			<div className="bg-base-200 border border-base-300 rounded-2xl p-4 sm:p-5">
				<div className="flex items-center gap-3.5">
					<div
						className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
							salesData.netProfit >= 0
								? "bg-primary text-primary-content"
								: "bg-error/15 text-error"
						}`}>
						<BanknoteArrowUp className="w-5 h-5" />
					</div>
					<div className="min-w-0">
						<h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
							Net Profit
						</h3>
						<p
							className={`text-2xl font-bold tabular-nums mt-0.5 truncate ${
								salesData.netProfit >= 0 ? "text-base-content" : "text-error"
							}`}>
							฿{salesData.netProfit.toFixed(2)}
						</p>
						<div className="flex flex-wrap gap-1.5 mt-0.5">
							<span className="badge badge-sm badge-primary font-semibold tabular-nums">
								Margin: {salesData.profitMargin.toFixed(1)}%
							</span>
							{salesData.netProfit < 0 && (
								<span className="badge badge-sm badge-error font-semibold">
									Loss
								</span>
							)}
						</div>
					</div>
				</div>
			</div>
		</div>
	);
};
