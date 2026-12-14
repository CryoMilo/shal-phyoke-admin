import { useQuery } from "@tanstack/react-query";
import { getDashboardData } from "../api/dashboard";
import { toBangkokDateString } from "../utils/dateUtils";

// One Bangkok day's raw reads; the page turns them into totals with processDashboardData.
export const useDashboardData = (date) =>
	useQuery({
		queryKey: ["dashboard", toBangkokDateString(date)],
		queryFn: () => getDashboardData(date),
		staleTime: 60_000,
	});
