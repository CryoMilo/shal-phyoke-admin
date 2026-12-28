import { Link, useLocation } from "@tanstack/react-router";
import { Settings, KeyRound, LogOut, ChevronRight } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useStaffAccess, DEFAULT_PERMISSIONS } from "../../queries/settings";
import { useAttention, useMyEmployee, usePhotoUrls } from "../../queries/employees";
import { Avatar } from "../employees/Avatar";
import { allowedPathsFor } from "../../utils/roles";
import { visibleNav } from "./nav";
import { useUnpaidOverheads } from "../../queries/overheads";
import { useCashNextStep } from "../../queries/cash";
import { reminderDue } from "../../utils/cashLogic";
import { useOrderRequests } from "../../queries/requests";
import { useT } from "../../i18n/language";
import { needsAdmin } from "../requests/requestLogic";

const row = "press flex w-full items-center gap-3 rounded-field px-3 h-11 text-[15px] text-left transition-colors";
const idle = "hover:bg-base-200";
const current = "bg-primary text-primary-content font-semibold";

const NavLink = ({ item, active, onNavigate, dot = false, count = 0 }) => {
	const Icon = item.icon;
	const t = useT();
	return (
		<Link
			to={item.path}
			onClick={onNavigate}
			aria-current={active ? "page" : undefined}
			className={`${row} ${active ? current : idle}`}>
			<Icon className="size-5 shrink-0" aria-hidden />
			<span>{t.label(item.name)}</span>
			{dot && <span className="ml-auto size-2 rounded-full bg-error" role="img" aria-label="needs attention" />}
			{count > 0 && (
				<span className={`ml-auto min-w-6 rounded-md px-1.5 text-center text-xs font-extrabold leading-6 ${active ? "bg-primary-content text-primary" : "bg-secondary text-secondary-content"}`} aria-label={`${count} waiting`}>
					{count}
				</span>
			)}
		</Link>
	);
};

// Staff: their photo and name, opening My profile (Change PIN and Log out live there).
const ProfileRow = ({ active, onNavigate }) => {
	const me = useMyEmployee().data;
	const photos = usePhotoUrls([me?.photo_path]);
	return (
		<Link to="/me" onClick={onNavigate} aria-current={active ? "page" : undefined} className={`${row} h-14 ${active ? current : idle}`}>
			<Avatar person={me ?? { id: "me", name: "?" }} url={photos[me?.photo_path]} size="sm" />
			<span className="min-w-0 flex-1">
				<span className="block truncate font-semibold">{me?.name ?? "My profile"}</span>
				<span className="block text-xs opacity-70">My profile</span>
			</span>
			<ChevronRight className="size-4 shrink-0 opacity-60" aria-hidden />
		</Link>
	);
};

// extra: a control beside the logo (computers have no top bar).
// The sidebar's content: header, the pages this person may open (scrolls), and the fixed account actions.
const SidebarNav = ({ onNavigate, onChangePin, extra }) => {
	const { pathname } = useLocation();
	const { profile, signOut, isAdmin, role, modules } = useAuth();
	const permissions = useStaffAccess().data?.permissions ?? DEFAULT_PERMISSIONS;
	// Admins count rarely: they open Count cash from the Cash page's top bar, so it isn't listed (nor dotted) here.
	const paths = allowedPathsFor(role, modules, permissions).filter((p) => !(isAdmin && p === "/count-cash"));
	const { groups, showTitles } = visibleNav(paths);
	const isDevice = role === "device";
	// The red dot: an active employee's document is expired or due within 30 days.
	const attention = useAttention({ enabled: isAdmin }).data ?? [];
	const docsDue = attention.some((a) => a.expired > 0 || a.expiring > 0);
	// And on Monthly overheads while any record is unpaid.
	const unpaid = (useUnpaidOverheads(isAdmin).data ?? 0) > 0;
	// And on Count cash when the opening count is missing or a close is late.
	const counts = groups.some((g) => g.items.some((i) => i.path === "/count-cash"));
	const countDue = reminderDue(useCashNextStep(counts).data);
	// Order requests: how many wait on an admin (to approve, slips to check).
	const waiting = needsAdmin(useOrderRequests(paths.includes("/order-requests")).data ?? []);
	const dotFor = (path) => (path === "/employees" && docsDue) || (path === "/monthly-overheads" && unpaid) || (path === "/count-cash" && countDue);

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
				{extra}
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
									<NavLink item={item} active={pathname === item.path || pathname.startsWith(`${item.path}/`)} onNavigate={onNavigate} dot={dotFor(item.path)} count={item.path === "/order-requests" ? waiting : 0} />
								</li>
							))}
						</ul>
					</div>
				))}
			</nav>

			<div className="space-y-0.5 border-t border-base-300 px-3 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
				{isAdmin && <NavLink item={{ name: "Settings", path: "/settings", icon: Settings }} active={pathname === "/settings"} onNavigate={onNavigate} />}
				{role === "staff" && <ProfileRow active={pathname === "/me"} onNavigate={onNavigate} />}
				{isDevice && (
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
				{role !== "staff" && (
					<button type="button" className={`${row} ${idle}`} onClick={() => signOut()}>
						<LogOut className="size-5 shrink-0" aria-hidden />
						<span>Sign out</span>
					</button>
				)}
			</div>
		</div>
	);
};

export default SidebarNav;
