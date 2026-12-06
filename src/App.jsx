import React, { useEffect } from "react";
import { Outlet, useLocation } from "@tanstack/react-router";
import Sidebar from "./components/Sidebar";
import { useAuth } from "./contexts/AuthContext";
import { Loading } from "./components/common/Loading";
import useOrderStore from "./stores/orderStore";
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
	const isLoginPage = location.pathname === "/login";
	const isNightMode = useOrderStore((state) => state.isNightMode);
	const newVersion = useVersionCheck();

	useEffect(() => {
		const theme = isNightMode ? "dim" : "bumblebee";
		document.documentElement.setAttribute("data-theme", theme);
	}, [isNightMode]);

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
				{user ? <Sidebar /> : <Outlet />}
				{user && <ShopRealtime />}
			</POSCrashBoundary>
		</div>
	);
}

export default App;
