import {
	BarChart,
	Bar,
	XAxis,
	YAxis,
	Tooltip,
	ResponsiveContainer,
	CartesianGrid,
} from "recharts";
import { Users, BarChart3 } from "lucide-react";

export const TrafficAnalyticsCard = ({ hourlyTraffic }) => {
	const CustomTooltip = ({ active, payload, label }) => {
		if (active && payload && payload.length) {
			return (
				<div className="bg-base-100 p-3 rounded-lg shadow-lg border border-base-300">
					<p className="font-bold text-base-content">{label}</p>
					<p className="text-sm text-base-content/80">
						Orders / Customers:{" "}
						<span className="font-semibold text-base-content tabular-nums">
							{payload[0].value}
						</span>
					</p>
					<p className="text-sm text-base-content/80">
						Revenue:{" "}
						<span className="font-semibold text-secondary tabular-nums">
							฿{payload[0].payload.revenue.toFixed(2)}
						</span>
					</p>
				</div>
			);
		}
		return null;
	};

	const hasData = hourlyTraffic && hourlyTraffic.some((h) => h.orders > 0);

	return (
		<section className="bg-base-200 border border-base-300 rounded-2xl p-4 sm:p-5 flex flex-col">
			<div className="flex items-start justify-between gap-2 mb-4">
				<div className="min-w-0">
					<h2 className="font-bold text-base sm:text-lg text-base-content">
						Customer Traffic Analytics
					</h2>
					<p className="text-xs sm:text-sm text-base-content/70 mt-0.5">
						Order volume breakdown by hour
					</p>
				</div>
				<div className="w-9 h-9 rounded-full bg-primary text-primary-content flex items-center justify-center shrink-0">
					<Users className="w-4 h-4" />
				</div>
			</div>

			<div className="h-64 w-full min-w-0">
				{hasData ? (
					<ResponsiveContainer
						width="100%"
						height="100%"
						minWidth={0}
						minHeight={0}>
						<BarChart
							data={hourlyTraffic}
							margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
							<CartesianGrid strokeDasharray="3 3" opacity={0.2} />
							<XAxis
								dataKey="hour"
								tick={{ fontSize: 11 }}
								interval="preserveStartEnd"
							/>
							<YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
							<Tooltip content={<CustomTooltip />} />
							<Bar
								dataKey="orders"
								name="Orders"
								fill="#D97706"
								radius={[4, 4, 0, 0]}
							/>
						</BarChart>
					</ResponsiveContainer>
				) : (
					<div className="h-full flex items-center justify-center text-base-content/60">
						<div className="text-center px-4">
							<BarChart3 className="w-9 h-9 mx-auto mb-2 text-base-content/30" />
							<p className="font-semibold text-sm text-base-content/80">
								No traffic data for this date
							</p>
							<p className="text-xs mt-1">
								Orders will appear broken down by hour here
							</p>
						</div>
					</div>
				)}
			</div>
		</section>
	);
};
