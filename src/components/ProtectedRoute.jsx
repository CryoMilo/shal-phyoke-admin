// src/components/ProtectedRoute.jsx
import { Navigate, useLocation } from "@tanstack/react-router";
import { useAuth } from "../contexts/AuthContext";
import { Loading } from "./common/Loading";
import { allowedPathsFor, canOpenPath, homePathFor } from "../utils/roles";

const ProtectedRoute = ({ children, requiredRole }) => {
	const { user, loading, isAdmin, role, modules, signOut } = useAuth();
	const { pathname } = useLocation();

	if (loading) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<Loading />
			</div>
		);
	}

	// If no user, redirect to login
	if (!user) {
		return <Navigate to="/login" />;
	}

	// Signed in, but the account has no role in app_metadata (e.g. an old session before Step 2).
	if (!role) {
		return (
			<div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
				<p>This account has no access yet. Please sign in again or ask an admin.</p>
				<button className="btn btn-primary" onClick={signOut}>
					Sign out
				</button>
			</div>
		);
	}

	if (requiredRole === "admin" && !isAdmin) {
		return <Navigate to={homePathFor(role, modules)} />;
	}

	// Devices only reach the pages of their modules (POS, Menu).
	if (role === "device" && !canOpenPath(allowedPathsFor(role, modules), pathname)) {
		return <Navigate to={homePathFor(role, modules)} />;
	}

	// If we get here, render the children
	return children;
};

export default ProtectedRoute;
