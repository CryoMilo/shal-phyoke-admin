import { Navigate } from "@tanstack/react-router";
import { useAuth } from "../contexts/AuthContext";
import { homePathFor } from "../utils/roles";

const RootIndex = () => {
	const { user, role, modules } = useAuth();

	if (!user) {
		return <Navigate to="/login" />;
	}

	return <Navigate to={homePathFor(role, modules)} />;
};

export default RootIndex;
