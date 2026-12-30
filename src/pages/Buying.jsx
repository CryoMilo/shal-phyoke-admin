import { Outlet, useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { useBoard, useBuyItems, useBuyVendors } from "../queries/buying";
import { useStaffDirectory } from "../queries/employees";
import { DESKTOP, useMediaQuery } from "../hooks/useMediaQuery";
import { ErrorState } from "../components/ui/ErrorState";
import { Segmented } from "../components/ui/Segmented";
import { SkeletonRows } from "../components/ui/Skeleton";
import { ItemsTab } from "../components/buying/ItemsTab";
import { OrdersTab } from "../components/buying/OrdersTab";
import { VendorsTab } from "../components/buying/VendorsTab";

const TABS = [
	{ value: "/buying", label: "Buying" },
	{ value: "/buying/items", label: "Items" },
	{ value: "/buying/vendors", label: "Vendors" },
];

// Buying (approved mockup, 2026-12-30-buying-admin-redesign): the tabs, over the page the address names. Admins only.
// data-grey: the shell's background turns grey, so the white panels stand out.
const Buying = () => {
	const { pathname } = useLocation();
	const { id, vendorId } = useParams({ strict: false });
	const go = useNavigate();
	const desktop = useMediaQuery(DESKTOP);
	const tab = TABS.findLast((t) => pathname.startsWith(t.value)).value;
	return (
		<div data-grey className="lg:p-2 min-[106rem]:p-4">
			{(desktop || !(id || vendorId)) && <Segmented className="mb-5 !bg-base-300/60 lg:mb-6 lg:max-w-[420px]" options={TABS} value={tab} onChange={(to) => go({ to })} />}
			<Outlet />
		</div>
	);
};

// Every tab needs all four; they stay loaded between tabs.
const Page = ({ tab }) => {
	const Tab = tab;
	const queries = [useBoard(), useBuyItems(), useBuyVendors(), useStaffDirectory()];
	if (queries.some((q) => q.error && !q.data)) return <ErrorState title="Couldn't load this page" onRetry={() => queries.forEach((q) => q.refetch())} />;
	if (queries.some((q) => !q.data)) return <SkeletonRows count={6} className="rounded-box bg-base-100 px-4 shadow-card" />;
	const [board, items, vendors, staff] = queries.map((q) => q.data);
	return <Tab board={board} items={items} vendors={vendors} people={staff.filter((p) => p.is_active)} />;
};
const own = (vendors) => vendors.filter((v) => !v.emergency); // Emergency is built in
const Items = ({ board, vendors, ...rest }) => <ItemsTab {...rest} vendors={own(vendors)} low={board.low ?? []} counts={board.counts ?? {}} />;
const Vendors = ({ board, vendors, ...rest }) => <VendorsTab {...rest} vendors={own(vendors)} checkers={board.checkers ?? []} />;

export const BuyingOrders = () => <Page tab={OrdersTab} />;
export const BuyingItems = () => <Page tab={Items} />;
export const BuyingVendors = () => <Page tab={Vendors} />;

export default Buying;
