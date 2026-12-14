import { Moon } from "lucide-react";
import useOrderStore from "../../stores/orderStore";

// Read-only sign in POS that the night menu is on; it's switched on the Menu items page.
const NightMenuBadge = () => {
	const isNightMode = useOrderStore((s) => s.isNightMode);
	if (!isNightMode) return null;
	return (
		<span className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-selector bg-secondary/10 px-2.5 py-1 text-sm font-medium text-secondary">
			<Moon className="size-4" aria-hidden />
			Night menu
		</span>
	);
};

export default NightMenuBadge;
