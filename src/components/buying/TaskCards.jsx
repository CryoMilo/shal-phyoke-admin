import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRightLeft, ChevronRight, ClipboardList, Siren, Truck } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useMine } from "../../queries/buying";
import { staffCards } from "./buyingLogic";

const ICONS = { emergency: Siren, count: ClipboardList, handed: ArrowRightLeft, arrival: Truck };

// What this person has to count, check or answer: under the top bar on every page until it is done. Staff only.
export const TaskCards = ({ className = "" }) => {
	const { role } = useAuth();
	const { pathname } = useLocation();
	const { data } = useMine({ enabled: role === "staff" });
	const cards = staffCards(data, pathname);
	if (!cards.length) return null;
	return (
		<nav aria-label="Stock tasks" className={className}>
			{cards.map(({ kind, title, sub, to }) => {
				const Icon = ICONS[kind];
				const urgent = kind === "emergency";
				return (
					<Link
						key={kind + to}
						to={to}
						className={`press flex w-full items-center gap-3 border-b px-4 py-2.5 text-left ${urgent ? "border-error/20 bg-error/10" : "border-primary-content/15 bg-primary text-primary-content"}`}>
						<Icon className={`size-6 flex-none ${urgent ? "text-error" : ""}`} aria-hidden />
						<span className="min-w-0 flex-1">
							<b className="block text-base font-semibold">{title}</b>
							<span className="block text-sm">{sub}</span>
						</span>
						<ChevronRight className="size-5 flex-none" aria-hidden />
					</Link>
				);
			})}
		</nav>
	);
};
