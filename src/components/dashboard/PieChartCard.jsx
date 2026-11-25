import {
	PieChart,
	Pie,
	ResponsiveContainer,
	Tooltip,
	Legend,
	Cell,
} from "recharts";
import { Calendar, PieChart as PieChartIcon } from "lucide-react";

export const PieChartCard = ({
	dailySales,
	totalItems,
	onChartClick,
	date,
}) => {
	const COLORS = [
		"#D97706",
		"#059669",
		"#0284C7",
		"#B45309",
		"#DC2626",
		"#CA8A04",
		"#0D9488",
		"#4B5563",
	];

	const isToday = date.toDateString() === new Date().toDateString();

	const CustomTooltip = ({ active, payload }) => {
		if (active && payload && payload.length) {
			return (
				<div className="bg-base-100 p-3 rounded-lg shadow-lg border border-base-300">
					<p className="font-bold text-base-content">{payload[0].payload.name}</p>
					<p className="text-sm text-base-content/80">
						Quantity:{" "}
						<span className="font-semibold text-base-content tabular-nums">
							{payload[0].value}
						</span>
					</p>
					<p className="text-sm text-base-content/80">
						Percentage:{" "}
						<span className="font-semibold text-base-content tabular-nums">
							{payload[0].payload.percentage.toFixed(1)}%
						</span>
					</p>
				</div>
			);
		}
		return null;
	};

	return (
		<section className="bg-base-200 border border-base-300 rounded-2xl p-4 sm:p-5 flex flex-col">
			<div className="flex flex-wrap items-start justify-between gap-2 mb-4">
				<div className="min-w-0">
					<h2 className="font-bold text-base sm:text-lg text-base-content">
						Top Selling Items
					</h2>
					<div className="flex flex-wrap items-center gap-2 mt-1">
						<Calendar className="w-3.5 h-3.5 text-base-content/70 shrink-0" />
						<span className="text-xs sm:text-sm text-base-content/70">
							{date.toLocaleDateString("en-US", {
								weekday: "long",
								month: "short",
								day: "numeric",
							})}
						</span>
						{!isToday && (
							<span className="badge badge-xs badge-warning font-semibold">
								Historical
							</span>
						)}
					</div>
				</div>
				<span className="badge badge-primary font-semibold tabular-nums shrink-0">
					{totalItems} items sold
				</span>
			</div>

			<div
				className="h-64 w-full min-w-0 cursor-pointer"
				onClick={onChartClick}>
				{dailySales.length > 0 ? (
					<ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
						<PieChart>
							<Pie
								data={dailySales}
								cx="50%"
								cy="50%"
								labelLine={false}
								outerRadius={76}
								fill="#D97706"
								dataKey="value"
								nameKey="name">
								{dailySales.map((entry, index) => (
									<Cell
										key={`cell-${index}`}
										fill={COLORS[index % COLORS.length]}
										stroke="var(--color-base-200, #f7f7f7)"
										strokeWidth={1.5}
									/>
								))}
							</Pie>
							<Tooltip content={<CustomTooltip />} />
							<Legend
								wrapperStyle={{ fontSize: "12px" }}
								formatter={(value) => (
									<span className="text-xs text-base-content/80">{value}</span>
								)}
							/>
						</PieChart>
					</ResponsiveContainer>
				) : (
					<div className="h-full flex items-center justify-center text-base-content/60">
						<div className="text-center px-4">
							<PieChartIcon className="w-9 h-9 mx-auto mb-2 text-base-content/30" />
							<p className="font-semibold text-sm text-base-content/80">
								No sales data for this date
							</p>
							<p className="text-xs mt-1">
								{isToday
									? "Start taking orders to see analytics"
									: "No sales recorded on this date"}
							</p>
						</div>
					</div>
				)}
			</div>

			{dailySales.length > 0 && (
				<div className="mt-3 text-center">
					<p className="text-xs text-base-content/60">
						Tap chart to view full item breakdown
					</p>
				</div>
			)}
		</section>
	);
};
