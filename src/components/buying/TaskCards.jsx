import { Link, useLocation } from "@tanstack/react-router";
import { ChevronRight, ClipboardList, HandHelping, Siren, Truck } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useT } from "../../i18n/language";
import { useMine } from "../../queries/buying";
import { staffTasks } from "./buyingLogic";
import { card, listRow } from "./parts";

const ICONS = { emergency: Siren, count: ClipboardList, help: HandHelping, arrival: Truck };

const Row = ({ kind, title, sub, to, className }) => {
	const Icon = ICONS[kind];
	return (
		<Link to={to} className={`press flex w-full items-center gap-3 px-4 py-2 text-left ${className}`}>
			<Icon className="size-6 flex-none" aria-hidden />
			<span className="min-w-0 flex-1">
				<b className="block text-base font-semibold leading-[1.7]">{title}</b>
				<span className="block text-sm leading-[1.7]">{sub}</span>
			</span>
			<ChevronRight className="size-5 flex-none opacity-60" aria-hidden />
		</Link>
	);
};

// One line under the top bar until everything is done. Staff only, and not on the stock pages it leads to.
export const TaskCards = ({ className = "" }) => {
	const { role } = useAuth();
	const t = useT();
	const { pathname } = useLocation();
	const { data } = useMine({ enabled: role === "staff" });
	const tasks = staffTasks(data, t);
	if (!tasks.length || /^\/stock(\/|$)/.test(pathname)) return null;
	const [first] = tasks;
	const one = tasks.length === 1 ? first : { kind: first.kind, title: t("thingsToDo", { n: tasks.length }), sub: t("first", { text: first.short ?? first.title }), to: "/stock" };
	return (
		<nav aria-label={t("toDo")} className={className}>
			<Row {...one} className="bg-primary text-primary-content" />
		</nav>
	);
};

export const TaskList = ({ tasks }) => (
	<ul className={card}>
		{tasks.map((task) => (
			<li key={task.kind + task.to} className={listRow}>
				<Row {...task} className="min-h-16 [&_b+span]:text-muted" />
			</li>
		))}
	</ul>
);
