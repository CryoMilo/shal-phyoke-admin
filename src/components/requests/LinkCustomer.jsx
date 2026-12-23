import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Link2, Search, UserPlus } from "lucide-react";
import { listCustomers } from "../../api/customers";
import { initials } from "./requestLogic";

const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null);
const digits = (s) => String(s ?? "").replace(/\D/g, "");

const place = (a) => String(a ?? "").split(",")[0].trim().toLowerCase();

// Old customers this request may be, before Approve (approved mockup M1, 2026-12-24). The part that matched is marked.
export function MatchRow({ r, busy, onLink, onNew }) {
	const hit = (c) => ({
		address: !!place(c.address) && place(c.address) === place(r.address),
		phone: digits(c.phone).length >= 8 && digits(c.phone) === digits(r.phone),
	});
	const Mark = ({ on, children }) => (on ? <mark className="rounded-sm bg-primary/50 px-0.5 text-base-content">{children}</mark> : children);
	return (
		<div className="mb-3 rounded-box bg-primary/15 px-3 pb-1 pt-2.5 text-sm">
			<p className="font-bold leading-snug text-primary-content">
				Possible match
				<small className="block text-xs font-normal">Is this an old customer? Their Messenger goes on the one you link.</small>
			</p>
			{(r.matches ?? []).map((c) => {
				const h = hit(c);
				return (
					<div key={c.id} className="mt-2 flex items-center gap-2.5 border-t border-primary/30 py-2.5">
						<span className="grid size-9 flex-none place-items-center rounded-full bg-secondary text-xs font-black text-secondary-content">{initials(c.name)}</span>
						<span className="min-w-0 flex-1 leading-snug">
							<b className="block truncate text-[14.5px]">{c.name}</b>
							<small className="block truncate text-xs">
								{c.address && <Mark on={h.address}>{c.address}</Mark>}
								{c.address && c.phone ? " · " : ""}
								{c.phone && <Mark on={h.phone}>{c.phone}</Mark>}
							</small>
						</span>
						<button type="button" disabled={busy} onClick={() => onLink(c)} className="press flex h-9 items-center gap-1.5 rounded-field bg-base-content px-3.5 text-[13.5px] font-bold text-base-100">
							<Link2 className="size-4" aria-hidden />
							Link
						</button>
					</div>
				);
			})}
			<button type="button" disabled={busy} onClick={onNew} className="press flex w-full items-center gap-2.5 border-t border-primary/30 pb-2 pt-2.5 text-left font-semibold">
				<span className="grid size-9 flex-none place-items-center rounded-lg bg-base-100">
					<UserPlus className="size-4" aria-hidden />
				</span>
				<span className="leading-snug">
					New customer
					<small className="block text-xs font-normal">None of these. A new one is made at payment.</small>
				</span>
			</button>
		</div>
	);
}

// The first row of a request's sheet: is this Messenger on a customer yet? (approved mockup L1/L3, 2026-12-23)
export function LinkRow({ r, onPick }) {
	const c = r.customer;
	if (!c)
		return (
			<button type="button" onClick={onPick} className="press mb-3 flex w-full items-center gap-2.5 rounded-box bg-base-200 px-3 py-2.5 text-left text-sm">
				<span className="grid size-7 flex-none place-items-center rounded-lg bg-base-300">
					<UserPlus className="size-4" aria-hidden />
				</span>
				<span className="flex-1 font-semibold leading-snug">
					New customer
					<small className="block text-xs font-normal text-muted">No customer has this Messenger yet</small>
				</span>
				<span className="flex items-center text-xs font-semibold text-primary-content">
					Link to existing
					<ChevronRight className="size-4" aria-hidden />
				</span>
			</button>
		);
	return (
		<div className="mb-3 flex items-center gap-2.5 rounded-box bg-success/15 px-3 py-2.5 text-sm">
			<span className="grid size-7 flex-none place-items-center rounded-lg bg-success/30 text-success-content">
				<Link2 className="size-4" aria-hidden />
			</span>
			<span className="flex-1 font-semibold leading-snug">
				{c.name}
				<small className="block text-xs font-normal text-muted">
					Linked · {c.orders ?? 0} order{c.orders === 1 ? "" : "s"}
					{c.last_order_at ? `, last ${day(c.last_order_at)}` : ""}
				</small>
			</span>
			<button type="button" onClick={onPick} className="press text-xs font-semibold text-muted underline underline-offset-2">
				Change
			</button>
		</div>
	);
}

const Row = ({ c, phone, busy, onPick }) => (
	<button type="button" disabled={busy} onClick={() => onPick(c)} className="press flex w-full items-center gap-2.5 border-b border-base-300 py-2.5 text-left last:border-b-0">
		<span className="grid size-9 flex-none place-items-center rounded-full bg-secondary text-xs font-black text-secondary-content">{initials(c.name)}</span>
		<span className="min-w-0 flex-1 leading-snug">
			<b className="block truncate text-[14.5px]">{c.name}</b>
			<small className="block truncate text-xs text-muted">
				{c.phone && (phone && digits(c.phone) === digits(phone) ? <mark className="rounded bg-primary/40 px-0.5 text-base-content">{c.phone}</mark> : c.phone)}
				{c.phone && (c.building_info || c.delivery_address) ? " · " : ""}
				{c.building_info || c.delivery_address || ""}
			</small>
		</span>
		<span className="flex-none text-right text-[11px] leading-tight text-muted">
			{c.total_orders ?? 0} orders
			{c.last_order_at && (
				<>
					<br />
					{day(c.last_order_at)}
				</>
			)}
		</span>
	</button>
);

const Group = ({ title, rows, ...rest }) =>
	rows.length > 0 && (
		<>
			<div className="mb-0.5 mt-3 text-xs font-semibold text-muted">{title}</div>
			{rows.map((c) => (
				<Row key={c.id} c={c} {...rest} />
			))}
		</>
	);

// The picker the sheet swaps to (mockup L2): same phone first, then similar names; typing searches every customer.
export function LinkPicker({ r, busy, onPick }) {
	const [term, setTerm] = useState("");
	const firstName = (r.messenger_name ?? "").trim().split(/\s+/)[0] ?? "";
	const find = (search) => () => (search.trim() ? listCustomers({ search, limit: 8 }) : []);
	// shortcut: the phone match is a text search, so "089 245 7781" stored with spaces misses "0892457781"; normalise phones if that bites.
	const samePhone = useQuery({ queryKey: ["customers", "link-phone", r.phone], queryFn: find(r.phone ?? ""), enabled: !!r.phone });
	const similar = useQuery({ queryKey: ["customers", "link-name", firstName], queryFn: find(firstName), enabled: firstName.length > 1 });
	const typed = useQuery({ queryKey: ["customers", "link-search", term.trim()], queryFn: find(term), enabled: term.trim().length > 0 });
	// Same phone means the same digits: a linked customer's saved address shows in this Messenger's app.
	const phoneRows = (samePhone.data ?? []).filter((c) => digits(c.phone) && digits(c.phone) === digits(r.phone));
	const nameRows = (similar.data ?? []).filter((c) => !phoneRows.some((p) => p.id === c.id) && c.id !== r.customer?.id);
	const props = { phone: r.phone, busy, onPick };
	return (
		<>
			<label className="mt-1 flex h-11 items-center gap-2 rounded-field border-[1.5px] border-base-300 bg-base-100 px-3 focus-within:border-primary">
				<Search className="size-4 text-muted" aria-hidden />
				<input
					autoFocus
					value={term}
					onChange={(e) => setTerm(e.target.value)}
					placeholder="Name or phone"
					aria-label="Search customers by name or phone"
					className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
				/>
			</label>
			{term.trim() ? (
				<>
					<Group title="Results" rows={(typed.data ?? []).filter((c) => c.id !== r.customer?.id)} {...props} />
					{typed.isSuccess && !typed.data.length && <p className="py-6 text-center text-sm text-muted">No customer matches “{term.trim()}”.</p>}
				</>
			) : (
				<>
					<Group title="Same phone" rows={phoneRows.filter((c) => c.id !== r.customer?.id)} {...props} />
					<Group title="Similar name" rows={nameRows} {...props} />
					{!phoneRows.length && !nameRows.length && (samePhone.isFetched || similar.isFetched) && (
						<p className="py-6 text-center text-sm text-muted">No likely match. Search by name or phone.</p>
					)}
				</>
			)}
		</>
	);
}
