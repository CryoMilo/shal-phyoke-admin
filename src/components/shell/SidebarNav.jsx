import { Link, useLocation } from "@tanstack/react-router";
import { ShieldCheck, KeyRound, LogOut } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useStaffAccess, DEFAULT_PERMISSIONS } from "../../queries/settings";
import { allowedPathsFor } from "../../utils/roles";
import { visibleNav } from "./nav";

const row = "press flex w-full items-center gap-3 rounded-field px-3 h-11 text-[15px] text-left transition-colors";
const idle = "hover:bg-base-200";
const current = "bg-primary text-primary-content font-semibold";

const NavLink = ({ item, active, onNavigate }) => {
	const Icon = item.icon;
	return (
		<Link
			to={item.path}
			onClick={onNavigate}
			aria-current={active ? "page" : undefined}
			className={`${row} ${active ? current : idle}`}>
			<Icon className="size-5 shrink-0" aria-hidden />
			<span>{item.name}</span>
		</Link>
	);
};

// The sidebar's content: header, the pages this person may open (scrolls), and the fixed account actions.
const SidebarNav = ({ onNavigate, onChangePin }) => {
	const { pathname } = useLocation();
	const { profile, signOut, isAdmin, role, modules } = useAuth();
	const permissions = useStaffAccess().data?.permissions ?? DEFAULT_PERMISSIONS;
	const { groups, showTitles } = visibleNav(allowedPathsFor(role, modules, permissions));
	const hasPin = role === "staff" || role === "device";

	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="flex items-center gap-3 px-4 py-4 border-b border-base-300">
				<img src="/logo.svg" alt="" className="size-11 rounded-full bg-base-200 p-1.5 border border-base-300" />
				<div className="min-w-0">
					<p className="text-lg font-bold text-secondary leading-tight">Shal Phyoke</p>
					<p className="text-xs text-muted truncate">
						<span className="capitalize">{role}</span>
						{(profile?.full_name ?? profile?.email) && ` · ${profile.full_name ?? profile.email}`}
					</p>
				</div>
			</div>

			<nav aria-label="Main" className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3">
				{groups.map((g, i) => (
					<div key={g.title ?? i} className={i > 0 ? "mt-2" : ""}>
						{showTitles && g.title && (
							<p className="px-3 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">{g.title}</p>
						)}
						<ul className="space-y-0.5">
							{g.items.map((item) => (
								<li key={item.path}>
									<NavLink item={item} active={pathname === item.path} onNavigate={onNavigate} />
								</li>
							))}
						</ul>
					</div>
				))}
			</nav>

			<div className="space-y-0.5 border-t border-base-300 px-3 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
				{isAdmin && (
					<NavLink
						item={{ name: "Staff access", path: "/staff-access-settings", icon: ShieldCheck }}
						active={pathname === "/staff-access-settings"}
						onNavigate={onNavigate}
					/>
				)}
				{hasPin && (
					<button
						type="button"
						className={`${row} ${idle}`}
						onClick={() => {
							onNavigate?.();
							onChangePin();
						}}>
						<KeyRound className="size-5 shrink-0" aria-hidden />
						<span>Change PIN</span>
					</button>
				)}
				<button type="button" className={`${row} ${idle}`} onClick={() => signOut()}>
					<LogOut className="size-5 shrink-0" aria-hidden />
					<span>Sign out</span>
				</button>
			</div>
		</div>
	);
};

export default SidebarNav;
