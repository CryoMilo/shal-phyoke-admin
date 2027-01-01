// src/router.jsx
import {
	createRouter,
	createRootRoute,
	createRoute,
	Navigate,
	Outlet,
} from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import App from "./App";
import Login from "./pages/Login";
import RootIndex from "./pages/RootIndex";
import Dashboard from "./pages/Dashboard";
import RegularMenu from "./pages/RegularMenu";
import MenuItemEditor from "./components/menu/MenuItemEditor";
import ItemPage from "./components/menu/ItemPage";
import QuickNotesPage from "./components/menu/QuickNotesPage";
import DetailsPage from "./components/menu/DetailsPage";
import Orders from "./pages/Orders";
import QuickNoteSettings from "./pages/QuickNoteSettings";
import DailyExpenses from "./pages/DailyExpenses";
import MonthlyOverheads from "./pages/MonthlyOverheads";
import Settings from "./pages/Settings";
import DispatchPage from "./pages/settings/DispatchPage";
import AlertsPage from "./pages/settings/AlertsPage";
import ScheduledPage from "./pages/settings/ScheduledPage";
import AccessPage from "./pages/settings/AccessPage";
import CheckInPage from "./pages/settings/CheckInPage";
import DevicesPage from "./pages/settings/DevicesPage";
import ShopDevicePage from "./pages/settings/ShopDevicePage";
import UnitsPage from "./pages/settings/UnitsPage";
import ClosedDaysPage from "./pages/settings/ClosedDaysPage";
import PillowPage from "./pages/settings/PillowPage";
import AppHomePage from "./pages/settings/AppHomePage";
import Cash from "./pages/Cash";
import CountCash from "./pages/CountCash";
import OrderRequests from "./pages/OrderRequests";
import Employees from "./pages/Employees";
import EmployeeProfile from "./pages/EmployeeProfile";
import MyProfile from "./pages/MyProfile";
import ClosingStock from "./pages/ClosingStock";
import Stock from "./pages/Stock";
import Buying, { BuyingAssign, BuyingItems, BuyingOrders, BuyingVendors } from "./pages/Buying";
import { CountPage } from "./components/buying/CountPage";
import { ComingPage, StaffArrivalPage } from "./components/buying/ArrivalPage";
import { StaffEmergencyPage } from "./components/buying/EmergencyPage";
import { VolunteerPage } from "./components/buying/VolunteerPage";
import Customers from "./pages/Customers";
import ProtectedRoute from "./components/ProtectedRoute";
import UiPreview from "./pages/UiPreview";

const CheckInPrint = lazy(() => import("./pages/CheckInPrint"));

const rootRoute = createRootRoute({
	component: () => <App />,
});

const loginRoute = createRoute({
	path: "/login",
	getParentRoute: () => rootRoute,
	component: Login,
});

// Admin-only routes
const dashboardRoute = createRoute({
	path: "/dashboard",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute requiredRole="admin">
			<Dashboard />
		</ProtectedRoute>
	),
});


// Root index redirect based on role
const rootIndexRoute = createRoute({
	path: "/",
	getParentRoute: () => rootRoute,
	component: RootIndex,
});

const monthlyOverheadsRoute = createRoute({
	path: "/monthly-overheads",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute requiredRole="admin">
			<MonthlyOverheads />
		</ProtectedRoute>
	),
});




// Staff + Admin accessible routes
// Menu: the list at /regular-menu, a dish and its own pages nested under it.
const menuRoute = createRoute({
	path: "/regular-menu",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<Outlet />
		</ProtectedRoute>
	),
});

const menuIndexRoute = createRoute({ path: "/", getParentRoute: () => menuRoute, component: RegularMenu });
// $itemId is "new" for a new dish (?kind=combo for a new combo). The layout holds the draft its pages share.
const menuItemRoute = createRoute({ path: "$itemId", getParentRoute: () => menuRoute, component: MenuItemEditor });
const menuItemIndexRoute = createRoute({ path: "/", getParentRoute: () => menuItemRoute, component: ItemPage });
const menuQuickNotesRoute = createRoute({ path: "quick-notes", getParentRoute: () => menuItemRoute, component: QuickNotesPage });
const menuDetailsRoute = createRoute({ path: "details", getParentRoute: () => menuItemRoute, component: DetailsPage });

const ordersRoute = createRoute({
	path: "/orders",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<Orders />
		</ProtectedRoute>
	),
});

// Admins only (ADMIN_ONLY): app orders waiting for approval and slips to check.
const orderRequestsRoute = createRoute({
	path: "/order-requests",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<OrderRequests />
		</ProtectedRoute>
	),
});

// Whoever takes orders counts the cash (allowedPathsFor adds it to the POS).
const countCashRoute = createRoute({
	path: "/count-cash",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<CountCash />
		</ProtectedRoute>
	),
});

const customersRoute = createRoute({
	path: "/customers",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<Customers />
		</ProtectedRoute>
	),
});

const quickNoteSettingsRoute = createRoute({
	path: "/quick-note-settings",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<QuickNoteSettings />
		</ProtectedRoute>
	),
});

// My items (staff), with a count, an arrival check, volunteering and the emergency order nested under it.
const stockRoute = createRoute({
	path: "/stock",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<Outlet />
		</ProtectedRoute>
	),
});
const stockIndexRoute = createRoute({ path: "/", getParentRoute: () => stockRoute, component: Stock });
const stockCountRoute = createRoute({ path: "count/$roundId", getParentRoute: () => stockRoute, component: CountPage });
const stockArrivalRoute = createRoute({ path: "arrival/$roundId", getParentRoute: () => stockRoute, component: StaffArrivalPage });
const stockComingRoute = createRoute({ path: "coming/$roundId", getParentRoute: () => stockRoute, component: ComingPage });
const stockVolunteerRoute = createRoute({ path: "volunteer", getParentRoute: () => stockRoute, component: VolunteerPage });
const stockEmergencyRoute = createRoute({ path: "emergency", getParentRoute: () => stockRoute, component: StaffEmergencyPage });

// Buying (admins): orders, items with who counts them, and vendors. $id is a round, or a vendor with none open.
const buyingRoute = createRoute({
	path: "/buying",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute requiredRole="admin">
			<Buying />
		</ProtectedRoute>
	),
});
const buyingIndexRoute = createRoute({ path: "/", getParentRoute: () => buyingRoute, component: BuyingOrders });
const buyingOrderRoute = createRoute({ path: "$id", getParentRoute: () => buyingRoute, component: BuyingOrders });
const buyingItemsRoute = createRoute({ path: "items", getParentRoute: () => buyingRoute, component: BuyingItems });
const buyingAssignRoute = createRoute({ path: "assign", getParentRoute: () => buyingRoute, component: BuyingAssign });
const buyingVendorsRoute = createRoute({ path: "vendors", getParentRoute: () => buyingRoute, component: BuyingVendors });
const buyingVendorRoute = createRoute({ path: "vendors/$vendorId", getParentRoute: () => buyingRoute, component: BuyingVendors });

const closingStockRoute = createRoute({
	path: "/closing-stock",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<ClosingStock />
		</ProtectedRoute>
	),
});

const dailyExpensesRoute = createRoute({
	path: "/daily-expenses",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<DailyExpenses />
		</ProtectedRoute>
	),
});

// Combos live on the Menu page now; old bookmarks land there.
const comboManagerRoute = createRoute({
	path: "/combo-manager",
	getParentRoute: () => rootRoute,
	component: () => <Navigate to="/regular-menu" replace />,
});

// Admin-only UI kit, not in the sidebar.
const uiPreviewRoute = createRoute({
	path: "/ui-preview",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute requiredRole="admin">
			<UiPreview />
		</ProtectedRoute>
	),
});


// Employees (admins): tabs in ?tab=, a profile per person. Old pages redirect to their tab.
const adminPage = (path, page) =>
	createRoute({
		path,
		getParentRoute: () => rootRoute,
		component: () => (
			<ProtectedRoute requiredRole="admin">{page}</ProtectedRoute>
		),
	});
const redirect = (path, to, search) => createRoute({ path, getParentRoute: () => rootRoute, component: () => <Navigate to={to} search={search} replace /> });
const employeesRoute = adminPage("/employees", <Employees />);
const employeeProfileRoute = adminPage("/employees/$employeeId", <EmployeeProfile />);
const settingsRoute = adminPage("/settings", <Settings />);
const settingsDispatchRoute = adminPage("/settings/dispatch", <DispatchPage />);
const settingsAlertsRoute = adminPage("/settings/alerts", <AlertsPage />);
const settingsScheduledRoute = adminPage("/settings/scheduled", <ScheduledPage />);
const settingsAccessRoute = adminPage("/settings/access", <AccessPage />);
const settingsCheckInRoute = adminPage("/settings/check-in", <CheckInPage />);
const checkInPrintRoute = adminPage(
	"/check-in-qr",
	<Suspense fallback={null}>
		<CheckInPrint />
	</Suspense>,
);
const settingsDevicesRoute = adminPage("/settings/devices", <DevicesPage />);
const settingsShopDeviceRoute = adminPage("/settings/shop-device", <ShopDevicePage />);
const settingsUnitsRoute = adminPage("/settings/units", <UnitsPage />);
const settingsClosedDaysRoute = adminPage("/settings/closed-days", <ClosedDaysPage />);
const settingsPillowRoute = adminPage("/settings/pillow", <PillowPage />);
const appHomeRoute = adminPage("/order-requests/home", <AppHomePage />);
const cashRoute = adminPage("/cash", <Cash />);
const oldEmployeesRoute = redirect("/employee-management", "/employees");
const oldDeliveryTripsRoute = redirect("/delivery-trips", "/employees", { tab: "trips" });
const oldTripSummaryRoute = redirect("/trip-summary", "/employees", { tab: "trips" });
const oldStaffAccessRoute = redirect("/staff-access-settings", "/settings");

// Staff: their own profile.
const myProfileRoute = createRoute({
	path: "/me",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<MyProfile />
		</ProtectedRoute>
	),
});

const routeTree = rootRoute.addChildren([
	uiPreviewRoute,
	loginRoute,
	rootIndexRoute,
	dashboardRoute,
	menuRoute.addChildren([menuIndexRoute, menuItemRoute.addChildren([menuItemIndexRoute, menuQuickNotesRoute, menuDetailsRoute])]),
	comboManagerRoute,
	ordersRoute,
	orderRequestsRoute,
	countCashRoute,
	customersRoute,
	quickNoteSettingsRoute,
	closingStockRoute,
	stockRoute.addChildren([stockIndexRoute, stockCountRoute, stockArrivalRoute, stockComingRoute, stockVolunteerRoute, stockEmergencyRoute]),
	buyingRoute.addChildren([buyingIndexRoute, buyingOrderRoute, buyingItemsRoute, buyingAssignRoute, buyingVendorsRoute, buyingVendorRoute]),
	dailyExpensesRoute,
	monthlyOverheadsRoute,
	employeesRoute,
	employeeProfileRoute,
	settingsRoute,
	settingsDispatchRoute,
	settingsAlertsRoute,
	settingsScheduledRoute,
	settingsAccessRoute,
	settingsCheckInRoute,
	checkInPrintRoute,
	settingsDevicesRoute,
	settingsShopDeviceRoute,
	settingsUnitsRoute,
	settingsClosedDaysRoute,
	settingsPillowRoute,
	appHomeRoute,
	cashRoute,
	myProfileRoute,
	oldEmployeesRoute,
	oldDeliveryTripsRoute,
	oldTripSummaryRoute,
	oldStaffAccessRoute,
]);

export const router = createRouter({ routeTree });
