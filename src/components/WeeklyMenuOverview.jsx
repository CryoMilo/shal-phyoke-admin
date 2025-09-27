// WeeklyMenuOverview.jsx
import { useEffect } from "react";
import { useWeeklyMenuStore } from "../stores/weeklyMenuStore";
import { Link } from "@tanstack/react-router";

export const WeeklyMenuOverview = () => {
	const {
		weeklyMenus,
		currentWeeklyMenu,
		setCurrentWeeklyMenu,
		fetchWeeklyMenus,
		loading,
	} = useWeeklyMenuStore();

	// ✅ Always fetch latest when landing
	useEffect(() => {
		fetchWeeklyMenus();
	}, [fetchWeeklyMenus]);

	return (
		<div className="p-6">
			<h1 className="text-3xl font-bold mb-4">Weekly Menus</h1>

			{loading && <p>Loading menus…</p>}

			{!loading && weeklyMenus.length === 0 && (
				<p className="text-gray-500">No menus yet.</p>
			)}

			<div className="grid gap-4">
				{weeklyMenus.map((menu) => (
					<div
						key={menu.id}
						className={`border p-4 rounded ${
							currentWeeklyMenu?.id === menu.id
								? "border-primary bg-primary/10"
								: "border-base-300"
						}`}>
						<div className="flex justify-between items-center">
							<div>
								<h2 className="font-bold">
									{menu.week_from} → {menu.week_to}
								</h2>
							</div>

							<Link
								to="/weekly-menu/builder"
								search={{ id: menu.id }} // optional if you need query
								className="btn btn-sm btn-outline"
								onClick={() => setCurrentWeeklyMenu(menu)} // ✅ Persist choice
							>
								Edit
							</Link>
						</div>
					</div>
				))}
			</div>
		</div>
	);
};
