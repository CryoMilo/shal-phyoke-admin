import { Calendar, BanknoteArrowUp, DollarSign, Receipt } from "lucide-react";

export const SummaryCards = ({ salesData }) => {
	return (
		<div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
			{/* Today's Income */}
			<div className="card bg-base-200">
				<div className="card-body">
					<div className="flex items-center">
						<div className="avatar placeholder">
							<div className="bg-success/20 text-success rounded-full w-12 grid place-content-center place-items-center">
								<DollarSign className="w-6 h-6" />
							</div>
						</div>
						<div className="ml-4">
							<h3 className="text-sm font-medium text-base-content/70">
								Today's Income
							</h3>
							<p className="text-3xl font-bold">
								฿{salesData.totalIncome.toFixed(2)}
							</p>
							<span className="text-xs text-base-content/50">
								{salesData.totalItems} items sold
							</span>
						</div>
					</div>
				</div>
			</div>

			{/* Today's Daily Expenses */}
			<div className="card bg-base-200">
				<div className="card-body">
					<div className="flex items-center">
						<div className="avatar placeholder">
							<div className="bg-error/20 text-error rounded-full w-12 grid place-content-center place-items-center">
								<Receipt className="w-6 h-6" />
							</div>
						</div>
						<div className="ml-4">
							<h3 className="text-sm font-medium text-base-content/70">
								Daily Expenses
							</h3>
							<p className="text-2xl font-bold text-error">
								฿{salesData.totalDailyExpenses.toFixed(2)}
							</p>
							<div className="flex gap-1 mt-1">
								<span className="badge badge-xs">
									{salesData.dailyExpenses?.length || 0} items
								</span>
								<span className="text-xs text-base-content/50">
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
			</div>

		</div>
	);
};
