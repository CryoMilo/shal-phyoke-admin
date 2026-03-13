import { useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useAuth } from "../contexts/AuthContext";
import {
	Home,
	UtensilsCrossed,
	Calendar,
	Menu,
	ChevronLeft,
	ChevronRight,
	ShoppingBasket,
	DollarSign,
	FileText,
	Box,
	TrendingDown,
	ShoppingCart,
	Settings2,
	LogOut,
	User,
} from "lucide-react";

const Sidebar = ({ children }) => {
	const location = useLocation();
	const [isCollapsed, setIsCollapsed] = useState(false);
	const { user, signOut, isAdmin } = useAuth();

	const isActiveRoute = (path) => location.pathname === path;
	const toggleSidebar = () => setIsCollapsed(!isCollapsed);
	const handleSignOut = async () => await signOut();

	// Base menu items accessible to all
	const baseMenuItems = [
		{ type: "divider", label: "Operations" },
		{ name: "Orders", path: "/orders", icon: ShoppingBasket },
		{ name: "Weekly Menu", path: "/weekly-menu", icon: Calendar },
		{ type: "divider", label: "Finance" },
		{ name: "Daily Cash", path: "/daily-cash", icon: DollarSign },
		{ name: "Daily Expenses", path: "/daily-expenses", icon: TrendingDown },
		{ type: "divider", label: "Menu" },
		{ name: "All Menu Items", path: "/all-menu", icon: UtensilsCrossed },
		{ name: "Regular Menu Items", path: "/regular-menu", icon: Menu },
		{ name: "Menu Status", path: "/menu-status", icon: Settings2 },
		{ type: "divider", label: "Inventory" },
		{ name: "Procurement", path: "/procurement", icon: ShoppingCart },
		{ name: "Inventory Items", path: "/inventory-items", icon: Box },
	];

	// Admin-Only Items
	const adminMenuItems = [
		{ type: "divider", label: "Admin Analysis" },
		{ name: "Dashboard", path: "/dashboard", icon: Home },
		{ name: "Monthly Overheads", path: "/monthly-overheads", icon: FileText },
		{ type: "divider", label: "Settings" },
		{ name: "Quick Note Settings", path: "/orders/settings", icon: Settings2 },
	];

	const menuStructure = [...baseMenuItems, ...(isAdmin ? adminMenuItems : [])];

	return (
		<div className="drawer lg:drawer-open">
			<input id="my-drawer-2" type="checkbox" className="drawer-toggle" />
			<div className="drawer-content flex flex-col">
				{/* Mobile Navbar */}
				<div className="navbar bg-base-300 lg:hidden">
					<div className="flex-none">
						<label htmlFor="my-drawer-2" className="btn btn-square btn-ghost">
							<Menu className="w-6 h-6" />
						</label>
					</div>
					<div className="flex-1">
						<span className="text-xl font-bold">Shal Phyoke Admin</span>
					</div>
					<div className="flex-none">
						<div className="dropdown dropdown-end">
							<label tabIndex={0} className="btn btn-ghost btn-circle avatar">
								<div className="w-10 rounded-full bg-primary flex items-center justify-center text-primary-content">
									<User className="w-5 h-5" />
								</div>
							</label>
							<ul tabIndex={0} className="mt-3 p-2 shadow menu menu-compact dropdown-content bg-base-100 rounded-box w-52">
								<li className="menu-title"><span>{user?.email}</span></li>
								<li><a onClick={handleSignOut}>Logout</a></li>
							</ul>
						</div>
					</div>
				</div>

				<main className="flex-1 p-4 overflow-x-hidden">
					{children}
				</main>
			</div>

			<div className="drawer-side">
				<label htmlFor="my-drawer-2" className="drawer-overlay"></label>
				<aside className={`min-h-full bg-base-200 transition-all duration-300 ${isCollapsed ? "w-16" : "w-64"}`}>
					<div className="p-4 border-b border-base-300 flex items-center justify-between">
						{!isCollapsed && (
							<div>
								<p className="text-xl font-bold">Shal Phyoke</p>
								<p className="text-xs uppercase badge badge-sm mt-1">{isAdmin ? 'Admin' : 'Staff'}</p>
							</div>
						)}
						<button onClick={toggleSidebar} className="btn btn-ghost btn-sm">
							{isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
						</button>
					</div>

					<ul className="menu p-4 space-y-1">
						{menuStructure.map((item, index) => {
							if (item.type === "divider") {
								return !isCollapsed && (
									<div key={index} className="py-2">
										<div className="text-[10px] font-black uppercase opacity-40 px-3 tracking-widest">{item.label}</div>
										<div className="divider my-1"></div>
									</div>
								);
							}
							const Icon = item.icon;
							return (
								<li key={item.path}>
									<Link to={item.path} className={`flex items-center rounded-lg ${isActiveRoute(item.path) ? "bg-primary text-primary-content" : "hover:bg-base-300"}`}>
										<Icon size={20} />
										{!isCollapsed && <span className="font-bold text-sm ml-2">{item.name}</span>}
									</Link>
								</li>
							);
						})}
					</ul>
				</aside>
			</div>
		</div>
	);
};

export default Sidebar;
