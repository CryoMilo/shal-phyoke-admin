import { Moon } from "lucide-react";
import useOrderStore from "../../stores/orderStore";

// Per phone: when on, the POS on this phone shows only the night menu.
const NightMenuSwitch = () => {
	const isNightMode = useOrderStore((s) => s.isNightMode);
	const toggleNightMode = useOrderStore((s) => s.toggleNightMode);
	return (
		<label className="mb-6 flex cursor-pointer items-center gap-3 rounded-box bg-base-100 shadow-card px-4 py-3">
			<Moon className="size-5 shrink-0 text-secondary" aria-hidden />
			<span className="flex-1 min-w-0">
				<span className="block font-semibold">Night menu</span>
				<span className="block text-sm text-muted">Only night items show in POS on this phone</span>
			</span>
			<input type="checkbox" role="switch" className="toggle toggle-primary" checked={isNightMode} onChange={toggleNightMode} />
		</label>
	);
};

export default NightMenuSwitch;
