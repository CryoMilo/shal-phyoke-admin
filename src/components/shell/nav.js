import { ClipboardList, PackageCheck, Truck, Inbox, ShoppingBasket, Home, UserCheck, Menu, Settings2, TrendingDown, FileText, Users, Banknote } from "lucide-react";

// The approved order and grouping; who sees which page is decided by allowedPathsFor.
export const NAV_GROUPS = [
	{
		title: null,
		items: [
			{ name: "Orders", path: "/orders", icon: ShoppingBasket },
			{ name: "Order requests", path: "/order-requests", icon: Inbox },
			{ name: "Dashboard", path: "/dashboard", icon: Home },
		],
	},
	{
		title: "Service",
		items: [
			{ name: "Customers", path: "/customers", icon: UserCheck },
		],
	},
	{
		title: "Menu",
		items: [
			{ name: "Menu", path: "/regular-menu", icon: Menu },
			{ name: "Quick notes", path: "/quick-note-settings", icon: Settings2 },
			{ name: "Closing stock", path: "/closing-stock", icon: ClipboardList },
			{ name: "My items", path: "/stock", icon: PackageCheck },
			{ name: "Procurement", path: "/buying", icon: Truck },
		],
	},
	{
		title: "Money",
		items: [
			{ name: "Count cash", path: "/count-cash", icon: Banknote },
			{ name: "Cash", path: "/cash", icon: Banknote },
			{ name: "Daily expenses", path: "/daily-expenses", icon: TrendingDown },
			{ name: "Monthly overheads", path: "/monthly-overheads", icon: FileText },
		],
	},
	{
		title: "Team",
		items: [
			{ name: "Employees", path: "/employees", icon: Users },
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

const TITLES = { "/settings": "Settings", "/me": "My profile" };
NAV_GROUPS.forEach((g) => g.items.forEach((i) => (TITLES[i.path] = i.name)));

// Nested pages (/regular-menu/abc) take their section's title.
export const pageTitle = (pathname) => TITLES[pathname] ?? TITLES[`/${pathname.split("/")[1]}`] ?? "Shal Phyoke";
