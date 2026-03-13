import { Navigate, useLocation } from "@tanstack/react-router";
import { useAuth } from "../contexts/AuthContext";
import { Loading } from "./common/Loading";

const ProtectedRoute = ({ children, requiredRole }) => {
	const { user, isAdmin, isStaff, loading } = useAuth();
	const location = useLocation();

	if (loading) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<Loading message="Checking permissions..." />
			</div>
		);
	}

	// 1. Not logged in
	if (!user) {
		return <Navigate to="/login" />;
	}

	// 2. Role-based redirect for the landing page "/"
	if (location.pathname === "/") {
		if (isAdmin) return <Navigate to="/dashboard" />;
		if (isStaff) return <Navigate to="/orders" />;
	}

	// 3. Admin-only check
	if (requiredRole === "admin" && !isAdmin) {
		// If staff tries to access admin page, send them to their home (Orders)
		return <Navigate to="/orders" />;
	}

	return children;
};

export default ProtectedRoute;
