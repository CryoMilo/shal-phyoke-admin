import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useClosingSheet } from "../queries/closing";
import { ErrorState } from "../components/ui/ErrorState";
import { Segmented } from "../components/ui/Segmented";
import { SkeletonRows } from "../components/ui/Skeleton";
import ClosingForm from "../components/closing/ClosingForm";
import ClosingDays from "../components/closing/ClosingDays";
import ClosingItems from "../components/closing/ClosingItems";

const TABS = [
	{ value: "days", label: "Days" },
	{ value: "items", label: "Items" },
];

const StaffToday = () => {
	const { data: sheet, error, refetch } = useClosingSheet();
	if (error && !sheet) return <ErrorState title="Couldn't load today's list" onRetry={refetch} />;
	if (!sheet) return <SkeletonRows count={8} className="mx-auto max-w-xl rounded-box bg-base-100 px-4 shadow-card" />;
	return <ClosingForm key={sheet.day} sheet={sheet} refetch={refetch} />;
};

// Closing stock (approved mockup, 2026-12-28): staff write down what is left at the end of the shift; admins read every
// day and choose the items. A record only: it never changes a stock count.
const ClosingStock = () => {
	const { isAdmin } = useAuth();
	const [tab, setTab] = useState("days");
	if (!isAdmin) return <StaffToday />;
	const tabs = <Segmented options={TABS} value={tab} onChange={setTab} />;
	return tab === "days" ? <ClosingDays tabs={tabs} /> : <ClosingItems tabs={tabs} />;
};

export default ClosingStock;
