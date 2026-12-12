import React from "react";
import { Outlet, useLocation } from "@tanstack/react-router";
import AppShell from "./components/shell/AppShell";
import { useAuth } from "./contexts/AuthContext";
import { Loading } from "./components/common/Loading";
import POSCrashBoundary from "./components/common/POSCrashBoundary";
import { useVersionCheck } from "./hooks/useVersionCheck";
import { useShopRealtime } from "./queries/realtime";

// Live order and menu refreshes, only while signed in.
const ShopRealtime = () => {
	useShopRealtime();
	return null;
};

function App() {
	const { user, loading } = useAuth();
	const location = useLocation();
	const isLoginPage = location.pathname === "/login" || location.pathname.startsWith("/payslips/"); // the payslip prints bare
	const newVersion = useVersionCheck();

	if (loading) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-base-100">
				<Loading message="Initializing application..." />
			</div>
		);
	}

	if (isLoginPage) {
		return <Outlet />;
	}

	return (
		<div className="min-h-screen bg-base-100">
			{newVersion && (
				<div role="status" className="alert alert-info rounded-none flex justify-between py-2">
					<span>A new version is ready</span>
					<button className="btn btn-sm" onClick={() => location.reload()}>
						Reload
					</button>
				</div>
			)}
			<POSCrashBoundary title="Application Screen Issue">
				{user ? <AppShell /> : <Outlet />}
				{user && <ShopRealtime />}
			</POSCrashBoundary>
		</div>
	);
}

export default App;
