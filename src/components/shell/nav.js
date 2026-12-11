import { ShoppingBasket, Home, UserCheck, Bike, Menu, Settings2, TrendingDown, FileText, Users } from "lucide-react";

// The approved order and grouping; who sees which page is decided by allowedPathsFor.
export const NAV_GROUPS = [
	{
		title: null,
		items: [
			{ name: "Orders", path: "/orders", icon: ShoppingBasket },
			{ name: "Dashboard", path: "/dashboard", icon: Home },
		],
	},
	{
		title: "Service",
		items: [
			{ name: "Customers", path: "/customers", icon: UserCheck },
			{ name: "Delivery trips", path: "/delivery-trips", icon: Bike },
		],
	},
	{
		title: "Menu",
		items: [
			{ name: "Menu", path: "/regular-menu", icon: Menu },
			{ name: "Quick notes", path: "/quick-note-settings", icon: Settings2 },
		],
	},
	{
		title: "Money",
		items: [
			{ name: "Daily expenses", path: "/daily-expenses", icon: TrendingDown },
			{ name: "Monthly overheads", path: "/monthly-overheads", icon: FileText },
		],
	},
	{
		title: "Team",
		items: [
			{ name: "Employees", path: "/employee-management", icon: Users },
			{ name: "Trip summary", path: "/trip-summary", icon: Bike },
		],
	},
];

// Group titles only help once the list is long; 5 pages or fewer read fine without them.
export const visibleNav = (allowedPaths) => {
	const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowedPaths.includes(i.path)) })).filter(
		(g) => g.items.length > 0,
	);
	const count = groups.reduce((n, g) => n + g.items.length, 0);
	return { groups, showTitles: count > 5 };
};

const TITLES = { "/staff-access-settings": "Staff access" };
NAV_GROUPS.forEach((g) => g.items.forEach((i) => (TITLES[i.path] = i.name)));

// Nested pages (/regular-menu/abc) take their section's title.
export const pageTitle = (pathname) => TITLES[pathname] ?? TITLES[`/${pathname.split("/")[1]}`] ?? "Shal Phyoke";
