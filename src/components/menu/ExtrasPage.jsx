import { Navigate } from "@tanstack/react-router";
import MenuItemExtrasManager from "../orders/MenuItemExtrasManager";
import { useMenuItemEditor } from "./useMenuItemEditor";
import SubPage from "./SubPage";

// Extras save at once (as before), so they need a saved dish.
const ExtrasPage = () => {
	const { itemId, isNew } = useMenuItemEditor();
	if (isNew) return <Navigate to="/regular-menu/$itemId" params={{ itemId }} replace />;
	return (
		<SubPage title="Extras / toppings">
			<MenuItemExtrasManager menuItemId={itemId} />
		</SubPage>
	);
};

export default ExtrasPage;
