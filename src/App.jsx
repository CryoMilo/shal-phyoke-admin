import React from "react";
import { Outlet, useLocation } from "@tanstack/react-router";
import Sidebar from "./components/Sidebar";
import { useAuth } from "./contexts/AuthContext";
import { Loading } from "./components/common/Loading";
import POSCrashBoundary from "./components/common/POSCrashBoundary";

function App() {
	const { user, loading } = useAuth();
	const location = useLocation();
	const isLoginPage = location.pathname === "/login";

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
			<POSCrashBoundary title="Application Screen Issue">
				{user ? <Sidebar /> : <Outlet />}
			</POSCrashBoundary>
		</div>
	);
}

export default App;
