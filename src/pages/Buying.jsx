import { Outlet, useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { useBoard, useBuyItems, useBuyVendors } from "../queries/buying";
import { useStaffDirectory } from "../queries/employees";
import { DESKTOP, useMediaQuery } from "../hooks/useMediaQuery";
import { ErrorState } from "../components/ui/ErrorState";
import { Segmented } from "../components/ui/Segmented";
import { SkeletonRows } from "../components/ui/Skeleton";
import { AssignTab } from "../components/buying/AssignTab";
import { ItemsTab } from "../components/buying/ItemsTab";
import { OrdersTab } from "../components/buying/OrdersTab";
import { VendorsTab } from "../components/buying/VendorsTab";

const ASSIGN = "/buying/assign";
const TABS = [
	{ value: "/buying", label: "Procurement" },
	{ value: "/buying/items", label: "Items" },
	{ value: ASSIGN, label: "Assign" },
	{ value: "/buying/vendors", label: "Vendors" },
];

// None while leaving: the address changes a moment before this page goes.
const tabOf = (pathname) => TABS.findLast((t) => pathname.startsWith(t.value))?.value;
const Tabs = ({ className = "" }) => {
	const go = useNavigate();
	const { pathname } = useLocation();
	return <Segmented className={`!bg-base-300/60 max-lg:[&>button]:flex-auto lg:max-w-[520px] ${className}`} options={TABS} value={tabOf(pathname)} onChange={(to) => go({ to })} />;
};
const spaced = <Tabs className="mb-5 lg:mb-6" />;

// Procurement (approved mockup, 2026-12-30-buying-admin-redesign; its address and code keep the name buying): the tabs, over the page the address names. Admins only.
// data-grey: the shell's background turns grey, so the white panels stand out.
const Buying = () => {
	const { pathname } = useLocation();
	const { id, vendorId } = useParams({ strict: false });
	const desktop = useMediaQuery(DESKTOP);
	return (
		<div data-grey className="lg:p-2 min-[106rem]:p-4">
			{(desktop || !(id || vendorId)) && tabOf(pathname) !== ASSIGN && spaced}
			<Outlet />
		</div>
	);
};

// Every tab needs all four; they stay loaded between tabs. above: shown while they load.
const Page = ({ tab, above }) => {
	const Tab = tab;
	const queries = [useBoard(), useBuyItems(), useBuyVendors(), useStaffDirectory()];
	if (queries.some((q) => q.error && !q.data)) 
		return (
			<>
				{above}
				<ErrorState title="Couldn't load this page" onRetry={() => queries.forEach((q) => q.refetch())} />
			</>
		);
	if (queries.some((q) => !q.data)) 
		return (
			<>
				{above}
				<SkeletonRows count={6} className="rounded-box bg-base-100 px-4 shadow-card" />
			</>
		);
	const [board, items, vendors, staff] = queries.map((q) => q.data);
	return <Tab board={board} items={items} vendors={vendors} people={staff.filter((p) => p.is_active)} />;
};
const own = (vendors) => vendors.filter((v) => !v.emergency); // Emergency is built in
const Items = ({ board, vendors, ...rest }) => <ItemsTab {...rest} vendors={own(vendors)} low={board.low ?? []} counts={board.counts ?? {}} />;
// Its filter shares the line with the tabs, so it places them itself.
const Assign = ({ items, vendors, people }) => <AssignTab items={items} vendors={own(vendors)} people={people} tabs={<Tabs className="w-full lg:w-auto lg:min-w-0 lg:flex-1" />} />;
const Vendors = ({ board, vendors, ...rest }) => <VendorsTab {...rest} vendors={own(vendors)} checkers={board.checkers ?? []} />;

export const BuyingOrders = () => <Page tab={OrdersTab} />;
export const BuyingItems = () => <Page tab={Items} />;
export const BuyingAssign = () => <Page tab={Assign} above={spaced} />;
export const BuyingVendors = () => <Page tab={Vendors} />;

export default Buying;
