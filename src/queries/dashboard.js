import { useQuery } from "@tanstack/react-query";
import { getDashboardData, getDashboardDay, getTopDishes } from "../api/dashboard";
import { toBangkokDateString } from "../utils/dateUtils";

// One Bangkok day's raw reads; the page turns them into totals with processDashboardData.
export const useDashboardData = (date) =>
	useQuery({
		queryKey: ["dashboard", toBangkokDateString(date)],
		queryFn: () => getDashboardData(date),
		staleTime: 60_000,
	});

export const useDashboardDay = (day) =>
	useQuery({ queryKey: ["dashboard", "day", day], queryFn: () => getDashboardDay(day), staleTime: 60_000 });

export const useTopDishes = (from, to) =>
	useQuery({ queryKey: ["dashboard", "dishes", from, to], queryFn: () => getTopDishes(from, to), staleTime: 60_000 });
