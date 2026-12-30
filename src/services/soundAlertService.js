import { playSound } from "../api/shopDevice";

export const AVAILABLE_SOUNDS = [
	{
		id: "bolt_arrived",
		title: "Bolt Arrived",
		subtitle: "Delivery rider waiting outside",
		icon: "Zap",
		badge: "Delivery",
		badgeColor: "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30",
		borderColor: "border-emerald-500/30 hover:border-emerald-500",
		activeBg: "bg-emerald-500/10",
		iconBg: "bg-emerald-500/15 text-emerald-400",
		btnHover: "hover:bg-emerald-600",
	},
	{
		id: "makro_arrived",
		title: "Makro Arrived",
		subtitle: "Store supply delivery arrived",
		icon: "ShoppingCart",
		badge: "Supplies",
		badgeColor: "bg-rose-500/15 text-rose-500 border border-rose-500/30",
		borderColor: "border-rose-500/30 hover:border-rose-500",
		activeBg: "bg-rose-500/10",
		iconBg: "bg-rose-500/15 text-rose-400",
		btnHover: "hover:bg-rose-600",
	},
	{
		id: "package_arrived",
		title: "Package Arrived",
		subtitle: "Parcel or mail package at door",
		icon: "Package",
		badge: "Parcel",
		badgeColor: "bg-amber-500/15 text-amber-500 border border-amber-500/30",
		borderColor: "border-amber-500/30 hover:border-amber-500",
		activeBg: "bg-amber-500/10",
		iconBg: "bg-amber-500/15 text-amber-400",
		btnHover: "hover:bg-amber-600",
	},
	{
		id: "pickup_call",
		title: "Please Pick up the call",
		subtitle: "Urgent incoming call announcement",
		icon: "PhoneCall",
		badge: "Phone Call",
		badgeColor: "bg-sky-500/15 text-sky-500 border border-sky-500/30",
		borderColor: "border-sky-500/30 hover:border-sky-500",
		activeBg: "bg-sky-500/10",
		iconBg: "bg-sky-500/15 text-sky-400",
		btnHover: "hover:bg-sky-600",
	},
];

// Asks for a sound on the shop speaker. The database keeps it until the shop computer has played it.
export const triggerSoundAlert = async (soundId, soundTitle = "") => {
	try {
		await playSound(soundId, soundTitle);
		return { success: true };
	} catch (error) {
		console.error("Failed to trigger sound alert:", error);
		return { success: false, error };
	}
};
