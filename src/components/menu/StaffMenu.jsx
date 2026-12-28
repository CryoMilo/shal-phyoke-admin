import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Moon, Search } from "lucide-react";
import { useMenuItems, useToggleMenuActive, useToggleShared } from "../../queries/menu";
import useOrderStore from "../../stores/orderStore";
import { Switch } from "../settings/parts";
import { SkeletonRows } from "../ui/Skeleton";
import { ErrorState } from "../ui/ErrorState";
import CountSheet from "./CountSheet";
import { staffMenu, staffSearch } from "./staffRows";

const Title = ({ children }) => <h2 className="mx-1 mb-2 mt-[22px] text-[15px] font-semibold">{children}</h2>;
const Card = ({ children }) => <div className="overflow-hidden rounded-box bg-base-100 shadow-card">{children}</div>;

const CountButton = ({ row, onClick }) => {
	const look = { count: "bg-primary font-semibold text-primary-content", left: "bg-base-200", cooking: "text-[15px] text-muted", plenty: "text-[15px] text-muted" }[row.show];
	const word = { count: "Count", cooking: "Cooking", plenty: "Plenty" }[row.show] ?? `${row.left} left`;
	return (
		<button type="button" aria-label={`${row.name}: ${word}`} onClick={onClick} className={`press flex h-11 min-w-24 shrink-0 items-center justify-center gap-1 rounded-field ${look}`}>
			{row.show === "left" ? (
				<>
					<b className="text-lg tabular-nums">{row.left}</b>
					<span className="text-[13px] text-muted">left</span>
				</>
			) : (
				word
			)}
		</button>
	);
};

const Fold = ({ name, rows, children }) => {
	const [open, setOpen] = useState(false);
	const Chevron = open ? ChevronDown : ChevronRight;
	return (
		<div className="border-b border-base-200 last:border-0">
			<button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press flex min-h-[54px] w-full items-center gap-3 px-4 text-left">
				<span className="flex-1 text-base font-semibold">{name}</span>
				<span className="text-[15px] tabular-nums text-muted">{rows.length}</span>
				<Chevron className="size-5 text-muted" aria-hidden />
			</button>
			{open && <div className="border-t border-base-200">{children}</div>}
		</div>
	);
};

// The Menu page as staff see it (approved mockup 2026-12-27-staff-menu.png, A): what is sold out, what to count, the
// shared items, and the rest folded. Names, prices, photos and stock settings are the admins' page (RegularMenu).
const StaffMenu = () => {
	const { items, shared, isPending, isError, refetch } = useMenuItems();
	const toggleDish = useToggleMenuActive();
	const toggleShared = useToggleShared();
	const isNightMode = useOrderStore((s) => s.isNightMode);
	const toggleNightMode = useOrderStore((s) => s.toggleNightMode);
	const [search, setSearch] = useState("");
	const [counting, setCounting] = useState(null);
	const menu = useMemo(() => staffMenu(items, shared), [items, shared]);

	const flip = (row, on) => {
		if (on === row.off) {
			if (row.kind === "shared") toggleShared.mutate({ id: row.id, inStock: on });
			else toggleDish.mutate({ id: row.id, isActive: on });
		}
		// Its count is 0: only a number brings it back.
		if (on && row.recount) setCounting(row);
	};

	const list = (rows) =>
		rows.map((row) => {
			const gone = row.off || row.recount;
			return (
				<div key={row.key} className="flex min-h-[60px] items-center gap-3 border-b border-base-200 px-4 last:border-0">
					<span className="min-w-0 flex-1 py-2">
						<span className="block truncate text-base font-semibold leading-relaxed">{row.name}</span>
						{row.sub && <span className="block text-[13px] text-muted">{row.sub}</span>}
					</span>
					{row.show && !gone ? (
						<CountButton row={row} onClick={() => setCounting(row)} />
					) : (
						<Switch on={!gone && !row.held} disabled={!gone && Boolean(row.held)} label={`In stock: ${row.name}`} onChange={(on) => flip(row, on)} />
					)}
				</div>
			);
		});

	if (isError) return <ErrorState title="The menu didn't load" onRetry={refetch} />;
	if (isPending) return <SkeletonRows count={6} className="mx-auto max-w-xl rounded-box bg-base-100 px-3 shadow-card" />;

	const found = search.trim() ? staffSearch(menu, search) : null;
	return (
		<div className="mx-auto max-w-xl">
			<label className="relative block">
				<span className="sr-only">Search</span>
				<Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
				<input
					type="search"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Search"
					className="h-11 w-full rounded-field border border-base-300 bg-base-100 pl-10 pr-3 text-[15px] outline-none transition-shadow focus:border-primary focus:ring-3 focus:ring-primary/25"
				/>
			</label>

			{found ? (
				<div className="mt-[22px]">{found.length ? <Card>{list(found)}</Card> : <p className="py-10 text-center font-semibold">No dishes match</p>}</div>
			) : (
				<>
					{menu.out.length > 0 && (
						<>
							<Title>Sold out now</Title>
							<Card>{list(menu.out)}</Card>
						</>
					)}
					{menu.counts.length > 0 && (
						<>
							<Title>How many left</Title>
							<Card>{list(menu.counts)}</Card>
						</>
					)}
					{menu.shared.length > 0 && (
						<>
							<Title>Shared items</Title>
							<Card>{list(menu.shared)}</Card>
						</>
					)}
					{menu.folds.length > 0 && (
						<>
							<Title>Everything else</Title>
							<Card>
								{menu.folds.map((f) => (
									<Fold key={f.name} {...f}>
										{list(f.rows)}
									</Fold>
								))}
							</Card>
						</>
					)}
					<div className="mt-[22px] flex items-center gap-3 rounded-box bg-base-100 px-4 py-3 shadow-card">
						<Moon className="size-5 shrink-0 text-secondary" aria-hidden />
						<span className="flex-1 font-semibold">Night menu</span>
						<Switch on={isNightMode} label="Night menu" onChange={toggleNightMode} />
					</div>
				</>
			)}

			{counting && <CountSheet key={counting.key} row={counting} onClose={() => setCounting(null)} />}
		</div>
	);
};

export default StaffMenu;
