// src/components/Sidebar.jsx
import { useMemo, useState } from "react";
import { Link, useLocation, Outlet } from "@tanstack/react-router";
import { useAuth } from "../contexts/AuthContext";
import { NAVIGATION_ITEMS } from "../config/navigation";
import { ChevronLeft, ChevronRight, LogOut } from "lucide-react";

const Sidebar = ({ children }) => {
	const location = useLocation();
	const [isCollapsed, setIsCollapsed] = useState(false);
	const { profile, signOut, isAdmin, isStaff } = useAuth();

	const userRole = isAdmin ? "admin" : isStaff ? "staff" : null;

	const isActiveRoute = (path) => location.pathname === path;
	const toggleSidebar = () => setIsCollapsed(!isCollapsed);
	const handleSignOut = async () => await signOut();

	const menuStructure = useMemo(() => {
		const structure = [];

		NAVIGATION_ITEMS.forEach((section) => {
			const allowedItems = section.items.filter((item) =>
				item.defaultRoles.includes(userRole)
			);

			if (allowedItems.length > 0) {
				structure.push({ type: "divider", label: section.section });
				allowedItems.forEach((item) => {
					structure.push(item);
				});
			}
		});

		// Remove the first divider if it exists
		if (structure.length > 0 && structure[0].type === "divider") {
			structure.shift();
		}

		return structure;
	}, [userRole]);

	return (
		<div className="drawer lg:drawer-open">
			<input id="my-drawer-2" type="checkbox" className="drawer-toggle" />

			<div className="drawer-content flex flex-col">
				{/* Navbar for mobile */}
				<div className="navbar bg-base-300 lg:hidden">
					<div className="flex-none">
						<label htmlFor="my-drawer-2" className="btn btn-square btn-ghost">
							<svg
								xmlns="http://www.w3.org/2000/svg"
								fill="none"
								viewBox="0 0 24 24"
								className="inline-block w-6 h-6 stroke-current">
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									strokeWidth="2"
									d="M4 6h16M4 12h16M4 18h16"></path>
							</svg>
						</label>
					</div>
					<div className="flex-1 flex items-center gap-2">
						<div className="avatar">
							<div className="w-8 h-8 rounded-md bg-base-100 flex items-center justify-center p-1 border border-base-300 shadow-sm">
								<img src="/logo.svg" alt="Logo" className="object-contain" />
							</div>
						</div>
						<span className="text-xl font-bold">Shal Phyoke</span>
					</div>
				</div>

				<main className="flex-1 p-4 overflow-x-hidden">
					{children || <Outlet />}
				</main>
			</div>

			{/* Sidebar */}
			<div className="drawer-side">
				<label
					htmlFor="my-drawer-2"
					aria-label="close sidebar"
					className="drawer-overlay"></label>

				<aside
					className={`min-h-full bg-base-200 transition-[width] duration-300 ease-in-out overflow-hidden flex flex-col ${
						isCollapsed ? "w-[72px]" : "w-64"
					}`}>
					{/* Header */}
					<div className="p-4 border-b border-base-300 h-[73px] flex items-center shrink-0 overflow-hidden">
						<div className="flex items-center w-full justify-between">
							<div
								className={`flex items-center gap-2 transition-opacity duration-300 ${
									isCollapsed ? "opacity-0 w-0" : "opacity-100 w-auto"
								}`}>
								<div className="avatar">
									<div className="w-10 h-10 rounded-md bg-base-100 flex items-center justify-center p-1 border border-base-300 shadow-sm">
										<img
											src="/logo.svg"
											alt="Logo"
											className="object-contain"
										/>
									</div>
								</div>
								{!isCollapsed && (
									<div>
										<p className="text-xl font-bold whitespace-nowrap">
											Shal Phyoke
										</p>
										<p className="text-xs capitalize badge badge-sm">
											{profile?.role}
										</p>
									</div>
								)}
							</div>
							<button
								onClick={toggleSidebar}
								className={`btn btn-ghost btn-sm rounded-lg p-1 hover:bg-base-300 transition-all duration-300 ${
									isCollapsed ? "mx-auto" : ""
								}`}
								title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
								{isCollapsed ? (
									<ChevronRight className="w-4 h-4" />
								) : (
									<ChevronLeft className="w-4 h-4" />
								)}
							</button>
						</div>
					</div>

					{/* Navigation */}
					<ul className="menu p-4 space-y-1 overflow-y-auto flex-1 overflow-x-hidden scrollbar-thin scrollbar-thumb-base-300">
						{menuStructure.map((item, index) => {
							if (item.type === "divider") {
								return (
									<div
										key={`divider-${index}`}
										className={`py-2 transition-all duration-300 ${
											isCollapsed ? "opacity-0 h-0" : "opacity-100"
										}`}>
										{!isCollapsed && (
											<>
												<div className="text-xs font-semibold text-gray-500 uppercase tracking-wider px-3">
													{item.label}
												</div>
												<div className="divider my-1"></div>
											</>
										)}
									</div>
								);
							}

							const Icon = item.icon;
							return (
								<li key={item.path}>
									<Link
										to={item.path}
										className={`flex items-center rounded-lg transition-all duration-200 ${
											isActiveRoute(item.path)
												? "bg-primary text-primary-content"
												: "hover:bg-base-300"
										} ${isCollapsed ? "justify-center p-3" : "gap-3 p-3"}`}
										title={isCollapsed ? item.name : ""}>
										<Icon className="w-5 h-5 shrink-0" />
										<span
											className={`font-medium whitespace-nowrap transition-all duration-300 ${
												isCollapsed
													? "opacity-0 w-0 invisible"
													: "opacity-100 w-auto visible"
											}`}>
											{item.name}
										</span>
									</Link>
								</li>
							);
						})}
					</ul>

					{/* Logout */}
					<div className="p-4 border-t border-base-300 shrink-0 bg-base-200">
						<button
							onClick={handleSignOut}
							className={`btn btn-ghost btn-sm w-full transition-all duration-300 ${
								isCollapsed ? "justify-center p-0" : "justify-start gap-2"
							}`}>
							<LogOut className="w-4 h-4" />
							{!isCollapsed && <span>Sign Out</span>}
						</button>
					</div>
				</aside>
			</div>
		</div>
	);
};

export default Sidebar;
