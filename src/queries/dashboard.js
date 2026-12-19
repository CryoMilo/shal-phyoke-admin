import { useQuery } from "@tanstack/react-query";
import { getDashboardDay, getTopDishes } from "../api/dashboard";

export const useDashboardDay = (day) =>
	useQuery({ queryKey: ["dashboard", "day", day], queryFn: () => getDashboardDay(day), staleTime: 60_000 });

export const useTopDishes = (from, to) =>
	useQuery({ queryKey: ["dashboard", "dishes", from, to], queryFn: () => getTopDishes(from, to), staleTime: 60_000 });
