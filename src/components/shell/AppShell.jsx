import { useState } from "react";
import { Outlet, useLocation } from "@tanstack/react-router";
import { Drawer } from "vaul";
import { Menu } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useMediaQuery, DESKTOP } from "../../hooks/useMediaQuery";
import ChangePinModal from "../accounts/ChangePinModal";
import SidebarNav from "./SidebarNav";
import { LanguageSwitch } from "./LanguageSwitch";
import { TaskCards } from "../buying/TaskCards";
import { pageTitle } from "./nav";
import { useT } from "../../i18n/language";
import { ShellHeaderProvider, ShellTitle } from "./ShellHeader";

// Computers: the sidebar stays open on the left. Phones and tablets: a top bar and a drawer from the right (thumb side).
const AppShell = () => {
	const desktop = useMediaQuery(DESKTOP);
	const { pathname } = useLocation();
	const { role, mustChangePin, adoptSession } = useAuth();
	const t = useT();
	const [open, setOpen] = useState(false);
	const [showChangePin, setShowChangePin] = useState(false);
	const hasPin = role === "staff" || role === "device";
	const openChangePin = () => setShowChangePin(true);

	return (
		<ShellHeaderProvider>
			{desktop ? (
				<div className="flex min-h-dvh">
					<aside className="sticky top-0 h-dvh w-64 shrink-0 border-r border-base-300 bg-base-100">
						<SidebarNav onChangePin={openChangePin} extra={<LanguageSwitch className="ml-auto" />} />
					</aside>
					<main className="flex-1 min-w-0 p-4 has-[[data-grey]]:bg-base-200 overflow-x-clip">
						<TaskCards className="mb-4 overflow-hidden rounded-box shadow-card" />
						<Outlet />
					</main>
				</div>
			) : (
				<div className="flex min-h-dvh flex-col">
					<header className="sticky top-0 z-30 border-b border-base-300 bg-base-100 pt-[env(safe-area-inset-top)]">
						<div className="flex h-14 items-center justify-between pl-[max(1rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))]">
							<ShellTitle fallback={t.label(pageTitle(pathname))} />
							{/* Pages can put a control here with a portal (New Order puts Drafts for staff). */}
							<div id="topbar-actions" className="ml-auto flex items-center" />
							<LanguageSwitch />
							<button
								type="button"
								aria-label="Open menu"
								onClick={() => setOpen(true)}
								className="press btn btn-ghost btn-square">
								<Menu className="size-6" aria-hidden />
							</button>
						</div>
						<TaskCards className="border-t border-base-300" />
					</header>
					<main className="flex-1 min-w-0 p-4 has-[[data-grey]]:bg-base-200 overflow-x-hidden">
						<Outlet />
					</main>
					<Drawer.Root open={open} onOpenChange={setOpen} direction="right">
						<Drawer.Portal>
							<Drawer.Overlay className="fixed inset-0 z-50 bg-black/30" />
							<Drawer.Content
								aria-describedby={undefined}
								className="fixed inset-y-0 right-0 z-50 flex w-64 flex-col bg-base-100 shadow-overlay outline-none pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)]">
								<Drawer.Title className="sr-only">Menu</Drawer.Title>
								<SidebarNav onNavigate={() => setOpen(false)} onChangePin={openChangePin} />
							</Drawer.Content>
						</Drawer.Portal>
					</Drawer.Root>
				</div>
			)}
			{hasPin && (showChangePin || mustChangePin) && (
				<ChangePinModal forced={mustChangePin} onClose={() => setShowChangePin(false)} onChanged={adoptSession} />
			)}
		</ShellHeaderProvider>
	);
};

export default AppShell;
