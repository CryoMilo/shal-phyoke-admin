import { ChevronRight } from "lucide-react";

// Buying's admin pages (approved mockup, 2026-12-30-buying-admin-redesign): a list, the work, and a panel that acts.
// Below 1280 px the panel moves into the work, or into a sheet.
export const THREE = "(min-width: 1280px)";
export const GRID =
	"lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start lg:gap-5 xl:grid-cols-[240px_minmax(0,1fr)_300px] min-[90rem]:grid-cols-[252px_minmax(0,1fr)_316px] min-[90rem]:gap-6 min-[106rem]:grid-cols-[320px_minmax(0,1fr)_420px] min-[106rem]:gap-8";
// The same without the panel.
export const GRID_TWO = "lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start lg:gap-5 xl:grid-cols-[240px_minmax(0,1fr)] min-[90rem]:grid-cols-[252px_minmax(0,1fr)] min-[90rem]:gap-6 min-[106rem]:grid-cols-[320px_minmax(0,1fr)] min-[106rem]:gap-8";
export const panel = "rounded-box bg-base-100 shadow-card";
export const field = "h-12 w-full min-w-0 rounded-field border border-base-300 bg-base-100 px-3 text-base outline-none focus:border-primary";

export const Aside = ({ children, ...rest }) => (
	<aside className={`${panel} sticky top-6 max-h-[calc(100dvh-48px)] overflow-y-auto p-6`} {...rest}>
		{children}
	</aside>
);

export const SectionHead = ({ children, right }) => (
	<div className="mb-1 flex items-baseline justify-between gap-3">
		<h3 className="text-[15px] font-semibold">{children}</h3>
		{right != null && <span className="text-sm tabular-nums text-muted">{right}</span>}
	</div>
);

export const Soft = ({ children, className = "", ...rest }) => (
	<button type="button" className={`press inline-flex h-11 flex-none items-center justify-center gap-2 rounded-field bg-base-200 px-4 text-[15px] font-semibold hover:bg-base-300 disabled:opacity-50 ${className}`} {...rest}>
		{children}
	</button>
);

export const Rows = ({ title, sub, right, children }) => (
	<section>
		<SectionHead right={right}>{title}</SectionHead>
		{sub && <p className="text-sm text-muted">{sub}</p>}
		<ul>{children}</ul>
	</section>
);

// A name with something on the right, only to read.
export const Plain = ({ name, right }) => (
	<li className="flex min-h-14 items-center justify-between gap-4 border-b border-base-200 py-2 last:border-0">
		<b className="min-w-0 text-[17px] font-semibold leading-[1.7]">{name}</b>
		<span className="flex-none text-[15px] tabular-nums text-muted">{right}</span>
	</li>
);

// The list on the left: one white card on phones, loose rows beside the work on computers.
export const navList = "max-lg:overflow-hidden max-lg:rounded-box max-lg:bg-base-100 max-lg:shadow-card lg:space-y-1";
export const NavRow = ({ on, icon, title, sub, late, right, onClick }) => (
	<li className="max-lg:border-b max-lg:border-base-200 max-lg:last:border-0">
		<button
			type="button"
			aria-current={on ? "true" : undefined}
			onClick={onClick}
			className={`press flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left lg:min-h-16 lg:rounded-box lg:px-3 ${on ? "lg:bg-base-100 lg:shadow-card" : "lg:hover:bg-base-300/50"}`}>
			{icon}
			<span className="min-w-0 flex-1">
				<b className="block text-base font-semibold">{title}</b>
				<span className={`block whitespace-pre-line text-sm leading-snug ${late ? "font-semibold text-error" : "text-muted"}`}>{sub}</span>
			</span>
			{right}
			<ChevronRight className="size-5 flex-none text-muted lg:hidden" aria-hidden />
		</button>
	</li>
);

// Below three columns: the page's main action, in reach of the thumb. inside: not at the end of the page, which then leaves the room for it (BAR_ROOM).
export const BAR_ROOM = "h-20";
export const BottomBar = ({ inside, children }) => (
	<>
		{!inside && <div className={BAR_ROOM} />}
		<div className="fixed inset-x-0 bottom-0 z-20 border-t border-base-300 bg-base-100 px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] lg:left-64 [&>*]:w-full">{children}</div>
	</>
);
