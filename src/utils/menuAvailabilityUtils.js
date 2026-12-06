/**
 * Whether a menu item can be ordered now. `item.extras` holds only active, unarchived extras
 * (menuStore.fetchAllMenuItems), so an item that requires an add-on needs at least one.
 */
export const isBaseItemAvailable = (item) => {
	if (!item || !item.is_active) return false;
	if (item.requires_addon && !(item.extras?.length > 0)) return false;
	return true;
};
