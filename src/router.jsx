// src/router.jsx
import {
	createRouter,
	createRootRoute,
	createRoute,
	Navigate,
	Outlet,
} from "@tanstack/react-router";
import App from "./App";
import Login from "./pages/Login";
import RootIndex from "./pages/RootIndex";
import Dashboard from "./pages/Dashboard";
import RegularMenu from "./pages/RegularMenu";
import MenuItemEditor from "./components/menu/MenuItemEditor";
import DishPage from "./components/menu/DishPage";
import QuickNotesPage from "./components/menu/QuickNotesPage";
import DetailsPage from "./components/menu/DetailsPage";
import ExtrasPage from "./components/menu/ExtrasPage";
import Orders from "./pages/Orders";
import QuickNoteSettings from "./pages/QuickNoteSettings";
import DailyExpenses from "./pages/DailyExpenses";
import MonthlyOverheads from "./pages/MonthlyOverheads";
import StaffAccessSettings from "./pages/StaffAccessSettings";
import EmployeeManagement from "./pages/EmployeeManagement";
import Customers from "./pages/Customers";
import ProtectedRoute from "./components/ProtectedRoute";
import DeliveryTripTracker from "./pages/DeliveryTripTracker";
import StaffTripSummary from "./pages/StaffTripSummary";
import UiPreview from "./pages/UiPreview";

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

const staffAccessSettingsRoute = createRoute({
	path: "/staff-access-settings",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute requiredRole="admin">
			<StaffAccessSettings />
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

const employeeManagementRoute = createRoute({
	path: "/employee-management",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute requiredRole="admin">
			<EmployeeManagement />
		</ProtectedRoute>
	),
});

const deliveryTripsRoute = createRoute({
	path: "/delivery-trips",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute requiredRole="admin">
			<DeliveryTripTracker />
		</ProtectedRoute>
	),
});

const staffTripSummaryRoute = createRoute({
	path: "/trip-summary",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<StaffTripSummary />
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
// $itemId is "new" for a new dish. The layout holds the draft its pages share.
const menuItemRoute = createRoute({ path: "$itemId", getParentRoute: () => menuRoute, component: MenuItemEditor });
const menuItemIndexRoute = createRoute({ path: "/", getParentRoute: () => menuItemRoute, component: DishPage });
const menuQuickNotesRoute = createRoute({ path: "quick-notes", getParentRoute: () => menuItemRoute, component: QuickNotesPage });
const menuDetailsRoute = createRoute({ path: "details", getParentRoute: () => menuItemRoute, component: DetailsPage });
const menuExtrasRoute = createRoute({ path: "extras", getParentRoute: () => menuItemRoute, component: ExtrasPage });

const ordersRoute = createRoute({
	path: "/orders",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<Orders />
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

const routeTree = rootRoute.addChildren([
	uiPreviewRoute,
	loginRoute,
	rootIndexRoute,
	dashboardRoute,
	menuRoute.addChildren([menuIndexRoute, menuItemRoute.addChildren([menuItemIndexRoute, menuQuickNotesRoute, menuDetailsRoute, menuExtrasRoute])]),
	comboManagerRoute,
	ordersRoute,
	customersRoute,
	quickNoteSettingsRoute,
	dailyExpensesRoute,
	monthlyOverheadsRoute,
	employeeManagementRoute,
	staffAccessSettingsRoute,
	deliveryTripsRoute,
	staffTripSummaryRoute,
]);

export const router = createRouter({ routeTree });
