import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import { useEmployees, useAttention, usePhotoUrls } from "../../queries/employees";
import { useAccounts } from "../../queries/accounts";
import { SearchFilterBar } from "../ui/SearchFilterBar";
import { FilterGroups } from "../ui/FilterGroups";
import { groupChips } from "../ui/filterChips";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { Avatar } from "./Avatar";
import EmployeeForm from "./EmployeeForm";
import { BirthdayBanner } from "./BirthdayBanner";
import { payText, shiftText } from "./employeeLogic";
import { birthdayIn } from "./birthdays";

const NONE = [];
const GROUPS = [
	{
		key: "status",
		label: "Show",
		options: [
			{ value: "all", label: "All" },
			{ value: "active", label: "Active" },
			{ value: "inactive", label: "Inactive" },
		],
	},
];
const DEFAULTS = { status: "active" };

// "Needs attention" tags for one person, most urgent first.
const tagsFor = (e, att) => {
	const t = [];
	if (!e.is_active) return [{ tone: "neutral", label: "Inactive" }];
	if (att?.expired) t.push({ tone: "error", label: att.expired === 1 ? "Document expired" : `${att.expired} documents expired` });
	if (att?.expiring) t.push({ tone: "warning", label: att.expiring === 1 ? "Document expires soon" : `${att.expiring} documents expire soon` });
	if (att?.waiting) t.push({ tone: "warning", label: att.waiting === 1 ? "Day-off request" : `${att.waiting} day-off requests` });
	const bd = birthdayIn(e.birthday);
	if (bd === 0) t.push({ tone: "birthday", label: "Birthday today" });
	else if (bd != null && bd <= 6) t.push({ tone: "birthday", label: "Birthday this week" });
	return t;
};

const Tag = ({ tone, label }) =>
	tone === "birthday" ? (
		<span className="badge badge-sm border-0 rounded-selector font-semibold bg-[#fce4ef] text-[#c2185b]">{label}</span>
	) : (
		<Badge tone={tone}>{label}</Badge>
	);

const StaffTab = () => {
	const navigate = useNavigate();
	const q = useEmployees();
	const attention = useAttention().data ?? NONE;
	const accounts = useAccounts().data ?? NONE;
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState(DEFAULTS);
	const [adding, setAdding] = useState(false);
	const employees = q.data ?? NONE;
	const photos = usePhotoUrls(employees.map((e) => e.photo_path));

	const rows = useMemo(() => {
		const att = Object.fromEntries(attention.map((a) => [a.employee_id, a]));
		const acc = Object.fromEntries(accounts.filter((a) => a.employee_id).map((a) => [a.employee_id, a]));
		const s = search.trim().toLowerCase();
		return employees
			.filter((e) => filters.status === "all" || (filters.status === "active") === e.is_active)
			.filter((e) => !s || [e.name, e.phone, e.position].some((x) => x?.toLowerCase().includes(s)))
			.map((e) => ({ e, tags: tagsFor(e, att[e.id]), account: acc[e.id] }))
			.sort((a, b) => {
				const urgent = (r) => (r.e.is_active && r.tags.some((t) => t.tone !== "birthday") ? 0 : 1);
				return urgent(a) - urgent(b) || a.e.name.localeCompare(b.e.name);
			});
	}, [employees, attention, accounts, search, filters]);

	const open = (id) => navigate({ to: "/employees/$employeeId", params: { employeeId: id } });

	return (
		<>
			<BirthdayBanner people={employees.filter((e) => e.is_active && birthdayIn(e.birthday) === 0)} />
			<SearchFilterBar
				search={search}
				onSearch={setSearch}
				placeholder="Name, phone or position"
				chips={groupChips(GROUPS, filters).filter((c) => filters[c.key] !== DEFAULTS[c.key])}
				onClearChip={(k) => setFilters((f) => ({ ...f, [k]: DEFAULTS[k] }))}
				onReset={() => setFilters(DEFAULTS)}
				action={
					<Button className="h-11 min-h-11 shrink-0" onClick={() => setAdding(true)}>
						<Plus className="size-[18px]" aria-hidden />
						<span className="max-sm:sr-only">New employee</span>
					</Button>
				}>
				<FilterGroups groups={GROUPS} values={filters} onChange={(p) => setFilters((f) => ({ ...f, ...p }))} />
			</SearchFilterBar>

			<div className="mt-3 overflow-hidden rounded-box bg-base-100 shadow-card">
				{q.isError ? (
					<ErrorState title="Couldn't load the staff" onRetry={q.refetch} />
				) : q.isPending ? (
					<SkeletonRows count={5} />
				) : rows.length === 0 ? (
					<p className="p-6 text-center text-sm text-muted">{search ? "Nobody matches" : "No employees yet"}</p>
				) : (
					<>
						<div className="hidden lg:grid grid-cols-[2.2fr_1.1fr_1.2fr_1.2fr_1.8fr] gap-3 border-b border-base-300 px-4 py-2.5 text-xs font-semibold text-muted">
							<span>Employee</span>
							<span>Shift</span>
							<span>Pay</span>
							<span>Account</span>
							<span>Needs attention</span>
						</div>
						<ul>
							{rows.map(({ e, tags, account }) => (
								<li key={e.id} className="border-b border-base-300 last:border-0">
									<button
										type="button"
										onClick={() => open(e.id)}
										className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-base-200 lg:grid-cols-[2.2fr_1.1fr_1.2fr_1.2fr_1.8fr] ${
											e.is_active ? "" : "opacity-55"
										}`}>
										<span className="flex min-w-0 items-center gap-3">
											<Avatar person={e} url={photos[e.photo_path]} ring={birthdayIn(e.birthday) === 0} />
											<span className="min-w-0">
												<span className="block truncate font-semibold">{e.name}</span>
												<span className="block truncate text-[13px] text-muted">
													{e.position}
													{shiftText(e) && (
														<span className="lg:hidden">
															{e.position ? " · " : ""}
															{shiftText(e)}
														</span>
													)}
												</span>
											</span>
										</span>
										<ChevronRight className="size-5 text-muted lg:hidden" aria-hidden />
										<span className="hidden lg:block tabular-nums">{shiftText(e) ?? "—"}</span>
										<span className="hidden lg:block tabular-nums">{payText(e)}</span>
										<span className="hidden lg:block text-[13px]">
											{account ? account.username : <Badge>No account</Badge>}
										</span>
										<span className="col-span-2 flex flex-wrap gap-1 pl-14 lg:col-span-1 lg:pl-0">
											{tags.map((t) => (
												<Tag key={t.label} {...t} />
											))}
										</span>
									</button>
								</li>
							))}
						</ul>
					</>
				)}
			</div>
			<EmployeeForm open={adding} onOpenChange={setAdding} />
		</>
	);
};

export default StaffTab;
