import { useState } from "react";
import { useBoard, useBuyItems, useBuyVendors } from "../queries/buying";
import { useStaffDirectory } from "../queries/employees";
import { ErrorState } from "../components/ui/ErrorState";
import { Segmented } from "../components/ui/Segmented";
import { SkeletonRows } from "../components/ui/Skeleton";
import { AssignTab } from "../components/buying/AssignTab";
import { ItemsTab } from "../components/buying/ItemsTab";
import { Overview } from "../components/buying/Overview";
import { VendorsTab } from "../components/buying/VendorsTab";

const TABS = [
	{ value: "buying", label: "Buying" },
	{ value: "items", label: "Items" },
	{ value: "vendors", label: "Vendors" },
	{ value: "assign", label: "Assign" },
];

// Shows children once every query has its data; children: (...data) => page.
const Loaded = ({ queries, children }) => {
	const failed = queries.find((q) => q.error && !q.data);
	if (failed) return <ErrorState title="Couldn't load this page" onRetry={() => queries.forEach((q) => q.refetch())} />;
	if (queries.some((q) => !q.data)) return <SkeletonRows count={6} className="rounded-box bg-base-100 px-4 shadow-card" />;
	return children(...queries.map((q) => q.data));
};

const Setup = ({ tab }) => {
	const Tab = { items: ItemsTab, vendors: VendorsTab, assign: AssignTab }[tab];
	return (
		<Loaded queries={[useBuyItems(), useBuyVendors(), useStaffDirectory(), useBoard()]}>
			{(items, vendors, staff, board) => <Tab items={items} vendors={vendors.filter((v) => !v.emergency)} people={staff.filter((p) => p.is_active)} low={board.low} checkers={board.checkers} />}
		</Loaded>
	);
};

const Orders = () => <Loaded queries={[useBoard()]}>{(board) => <Overview board={board} />}</Loaded>;

// Buying (approved mockup, 2026-12-29): orders by vendor, and the items, vendors and people behind them. Admins only.
const Buying = () => {
	const [tab, setTab] = useState("buying");
	return (
		<div className={`mx-auto ${tab === "assign" ? "max-w-5xl" : "max-w-xl"}`}>
			<Segmented className="mx-auto mb-4 max-w-xl" options={TABS} value={tab} onChange={setTab} />
			{tab === "buying" ? <Orders /> : <Setup key={tab} tab={tab} />}
		</div>
	);
};

export default Buying;
