export const PerformanceCard = ({ salesData }) => {
	return (
		<section className="bg-base-200 border border-base-300 rounded-2xl p-4 sm:p-5 space-y-4">
			<h2 className="font-bold text-base sm:text-lg text-base-content">
				Today&apos;s Performance
			</h2>

			{/* Orders & Items Summary Strip */}
			<div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-base-300 bg-base-100 border border-base-300 rounded-xl">
				<div className="flex items-center justify-between p-3.5 sm:p-4">
					<div>
						<p className="text-xs font-medium text-base-content/70">
							Total Orders
						</p>
						<p className="text-2xl font-bold text-base-content tabular-nums mt-0.5">
							{salesData.totalOrders}
						</p>
					</div>
					<div className="text-right">
						<p className="text-xs font-medium text-base-content/70">
							Avg Value
						</p>
						<p className="text-lg font-semibold text-base-content tabular-nums mt-0.5">
							฿{salesData.avgOrderValue.toFixed(2)}
						</p>
					</div>
				</div>

				<div className="flex items-center justify-between p-3.5 sm:p-4">
					<div>
						<p className="text-xs font-medium text-base-content/70">
							Items Sold
						</p>
						<p className="text-2xl font-bold text-secondary tabular-nums mt-0.5">
							{salesData.totalItems}
						</p>
					</div>
					<div className="text-right">
						<p className="text-xs font-medium text-base-content/70">
							Per Order
						</p>
						<p className="text-lg font-semibold text-base-content tabular-nums mt-0.5">
							{salesData.totalOrders > 0
								? (salesData.totalItems / salesData.totalOrders).toFixed(1)
								: "0.0"}
						</p>
					</div>
				</div>
			</div>

			<div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
				{/* Sales Breakdown */}
				<div className="bg-base-100 border border-base-300 rounded-xl p-3.5 sm:p-4">
					<p className="text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-3">
						Sales Breakdown
					</p>
					<div className="space-y-2 text-sm">
						<div className="flex justify-between">
							<span className="text-base-content/80">Cash Sales</span>
							<span className="font-medium text-base-content tabular-nums">
								฿{salesData.cashSales.toFixed(2)}
							</span>
						</div>
						<div className="flex justify-between">
							<span className="text-base-content/80">QR Sales</span>
							<span className="font-medium text-base-content tabular-nums">
								฿{salesData.qrSales.toFixed(2)}
							</span>
						</div>
						<div className="flex justify-between font-medium">
							<span className="text-base-content/80">Delivery Fees</span>
							<span className="text-base-content tabular-nums">
								฿{salesData.totalDeliveryFees.toFixed(2)}
							</span>
						</div>
						<div className="flex justify-between border-t border-base-300 pt-2.5 mt-2.5">
							<span className="font-semibold text-base-content">
								Total Income
							</span>
							<span className="font-bold text-success tabular-nums">
								฿{salesData.totalIncome.toFixed(2)}
							</span>
						</div>
					</div>
				</div>

				{/* Order Exceptions (Cancelled & Refunded) */}
				<div className="bg-base-100 border border-base-300 rounded-xl p-3.5 sm:p-4 flex flex-col justify-between">
					<p className="text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-3">
						Order Exceptions
					</p>
					<div className="grid grid-cols-2 divide-x divide-base-300">
						<div className="pr-3">
							<p className="text-xs text-base-content/70">Cancelled Orders</p>
							<p className="text-2xl font-bold text-error tabular-nums mt-0.5">
								{salesData.cancelledCount || 0}
							</p>
							<p className="text-xs text-base-content/60 tabular-nums mt-0.5">
								฿{(salesData.cancelledAmount || 0).toFixed(2)}
							</p>
						</div>
						<div className="pl-4">
							<p className="text-xs text-base-content/70">Refunded Orders</p>
							<p className="text-2xl font-bold text-warning tabular-nums mt-0.5">
								{salesData.refundedCount || 0}
							</p>
							<p className="text-xs text-base-content/60 tabular-nums mt-0.5">
								฿{(salesData.refundedAmount || 0).toFixed(2)}
							</p>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
};
