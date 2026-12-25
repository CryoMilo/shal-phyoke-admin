import { useQuery } from "@tanstack/react-query";
import { getDashboardDay, getDishSales } from "../api/dashboard";

export const useDashboardDay = (day) =>
	useQuery({ queryKey: ["dashboard", "day", day], queryFn: () => getDashboardDay(day), staleTime: 60_000 });

export const useDishSales = (from, to) =>
	useQuery({ queryKey: ["dashboard", "dishes", from, to], queryFn: () => getDishSales(from, to), staleTime: 60_000 });
