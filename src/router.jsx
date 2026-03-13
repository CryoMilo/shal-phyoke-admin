import {
	createRouter,
	createRootRoute,
	createRoute,
} from "@tanstack/react-router";
import App from "./App";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import AllMenu from "./pages/AllMenu";
import WeeklyMenu from "./pages/WeeklyMenu";
import { MenuStatusManagement } from "./pages/MenuStatusManagement";
import RegularMenu from "./pages/RegularMenu";
import Orders from "./pages/Orders";
import QuickNoteSettings from "./pages/QuickNoteSettings";
import DailyCash from "./pages/DailyCash";
import DailyExpenses from "./pages/DailyExpenses";
import MonthlyOverheads from "./pages/MonthlyOverheads";
import Procurement from "./pages/Procurement";
import InventoryItems from "./pages/InventoryItems";
import ProtectedRoute from "./components/ProtectedRoute";

// 1. Root route
const rootRoute = createRootRoute({
	component: () => <App />,
});

// 2. Login route
const loginRoute = createRoute({
	path: "/login",
	getParentRoute: () => rootRoute,
	component: Login,
});

// 3. Index route (Role-based redirect)
const indexRoute = createRoute({
	path: "/",
	getParentRoute: () => rootRoute,
	beforeLoad: async () => {
		// Redirection is handled in App.jsx or Login.jsx for simplicity in this setup
		// but we define the route to avoid 404
	},
	component: () => <ProtectedRoute />, // Redirect logic inside ProtectedRoute
});

// 4. Admin-Only Routes
const dashboardRoute = createRoute({
	path: "/dashboard",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute requiredRole="admin">
			<Dashboard />
		</ProtectedRoute>
	),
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

// 5. Shared Routes (Admin + Staff)
const allMenuRoute = createRoute({
	path: "/all-menu",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<AllMenu />
		</ProtectedRoute>
	),
});

const weeklyMenuRoute = createRoute({
	path: "/weekly-menu",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<WeeklyMenu />
		</ProtectedRoute>
	),
});

const menuStatusRoute = createRoute({
	path: "/menu-status",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<MenuStatusManagement />
		</ProtectedRoute>
	),
});

const regularMenuRoute = createRoute({
	path: "/regular-menu",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<RegularMenu />
		</ProtectedRoute>
	),
});

const ordersRoute = createRoute({
	path: "/orders",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<Orders />
		</ProtectedRoute>
	),
});

const ordersSettingsRoute = createRoute({
	path: "/settings",
	getParentRoute: () => ordersRoute,
	component: () => (
		<ProtectedRoute>
			<QuickNoteSettings />
		</ProtectedRoute>
	),
});

const dailyCashRoute = createRoute({
	path: "/daily-cash",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<DailyCash />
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

const procurementRoute = createRoute({
	path: "/procurement",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<Procurement />
		</ProtectedRoute>
	),
});

const inventoryItemsRoute = createRoute({
	path: "/inventory-items",
	getParentRoute: () => rootRoute,
	component: () => (
		<ProtectedRoute>
			<InventoryItems />
		</ProtectedRoute>
	),
});

// 6. Combine
const routeTree = rootRoute.addChildren([
	indexRoute,
	loginRoute,
	dashboardRoute,
	allMenuRoute,
	weeklyMenuRoute,
	menuStatusRoute,
	regularMenuRoute,
	ordersRoute.addChildren([ordersSettingsRoute]),
	dailyCashRoute,
	dailyExpensesRoute,
	monthlyOverheadsRoute,
	procurementRoute,
	inventoryItemsRoute,
]);

export const router = createRouter({ routeTree });
