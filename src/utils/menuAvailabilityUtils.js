/**
 * Whether a menu item can be ordered now. `item.extras` holds only active, unarchived extras
 * (api/menu listMenuItems), and `out_by` names the shared items that are out, so an item that requires an add-on needs at least one.
 */
export const isBaseItemAvailable = (item) => {
	if (!item || !item.is_active || item.out_by?.length) return false;
	if (item.requires_addon && !(item.extras?.length > 0)) return false;
	return true;
};

// The counted shared items a dish uses: they are counted instead of the dish itself.
export const countedShared = (item, shared = []) => shared.filter((s) => s.counted && item?.shared_ids?.includes(s.id));
