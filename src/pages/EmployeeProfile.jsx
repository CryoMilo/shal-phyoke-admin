import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { ChevronLeft, Pencil, Plus, Trash2 } from "lucide-react";
import {
	useEmployee,
	usePhotoUrls,
	useDocuments,
	usePersonTimeOff,
	usePayTrips,
	useAdvances,
	usePersonPayslips,
	useUploadPhoto,
	useAddAdvance,
	useDeleteAdvance,
	useUpdateEmployee,
	useDeleteTimeOff,
} from "../queries/employees";
import { useAccounts, useRunAccount, isLocked } from "../queries/accounts";
import { Segmented } from "../components/ui/Segmented";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { Field } from "../components/ui/Field";
import { DateField } from "../components/ui/PickerFields";
import { FormPage } from "../components/ui/FormPage";
import { ErrorState } from "../components/ui/ErrorState";
import { Skeleton } from "../components/ui/Skeleton";
import { Avatar } from "../components/employees/Avatar";
import { BirthdayBanner } from "../components/employees/BirthdayBanner";
import EmployeeForm from "../components/employees/EmployeeForm";
import DocumentsList from "../components/employees/DocumentsList";
import TimeOffForm from "../components/employees/TimeOffForm";
import DecideDialog from "../components/employees/DecideDialog";
import PinAccountModal from "../components/accounts/PinAccountModal";
import PayslipList from "../components/employees/PayslipList";
import { usePayDrafts } from "../components/employees/usePayDrafts";
import { LatenessRecord, MistakesRecord } from "../components/penalties/PersonRecord";
import { birthdayIn, ageOn } from "../components/employees/birthdays";
import { dayLabel, docStatus, groupRequests, lengthLabel, maskAccount, monthLabel, payText, requestDates, shiftText, thisMonth } from "../components/employees/employeeLogic";
import { formatBaht } from "../utils/money";
import { toBangkokDateString } from "../utils/dateUtils";
import { showToast } from "../utils/toastUtils";

const SECTIONS = [
	{ value: "overview", label: "Overview" },
	{ value: "documents", label: "Documents" },
	{ value: "time", label: "Absences" },
	{ value: "trips", label: "Trips" },
	{ value: "money", label: "Pay" },
	{ value: "account", label: "Account" },
];

const Card = ({ title, action, children, className = "" }) => (
	<section className={`mb-3 rounded-box bg-base-100 p-4 shadow-card ${className}`}>
		{title && (
			<div className="mb-2 flex items-center justify-between gap-2">
				<h3 className="text-[15px] font-semibold">{title}</h3>
				{action}
			</div>
		)}
		{children}
	</section>
);

const Stat = ({ label, value }) => (
	<div className="rounded-box bg-base-100 p-3.5 shadow-card">
		<div className="text-xs text-muted">{label}</div>
		<div className="text-xl font-bold tabular-nums">{value}</div>
	</div>
);

const STATUS = { waiting: ["warning", "Waiting"], approved: ["success", "Approved"], declined: ["neutral", "Declined"] };

// ── Sections ──
const Overview = ({ month, timeOff, docs, trips, advances, draft, onDecide }) => {
	const waiting = groupRequests(timeOff.filter((r) => r.status === "waiting"));
	const soon = docs.filter((d) => !d.replaced_by && docStatus(d).rank < 2);
	const monthOff = timeOff.filter((r) => r.absence_date.startsWith(month) && r.status === "approved");
	return (
		<>
			<div className="mb-3 grid grid-cols-2 gap-2.5 md:grid-cols-4">
				<Stat label={`Days off · ${monthLabel(month).split(" ")[0]}`} value={monthOff.reduce((n, r) => n + Number(r.points), 0)} />
				<Stat label="Trips" value={trips.length} />
				<Stat label="Advances" value={formatBaht(advances.reduce((n, a) => n + Number(a.amount), 0))} />
				<Stat label="Pay so far" value={draft ? formatBaht(draft.slip.net) : "—"} />
			</div>
			<Card title="Needs attention">
				{!waiting.length && !soon.length && <p className="py-2 text-sm text-muted">Nothing right now.</p>}
				{waiting.map((g) => (
					<div key={g.key} className="flex flex-wrap items-center justify-between gap-2 border-b border-base-300 py-2.5 last:border-0">
						<div>
							<div className="font-semibold">Day-off request · {requestDates(g)}</div>
							{g.first.reason && <div className="text-xs text-muted">“{g.first.reason}”</div>}
						</div>
						<div className="flex gap-2">
							<Button size="sm" variant="secondary" onClick={() => onDecide(g, "declined")}>
								Decline
							</Button>
							<Button size="sm" onClick={() => onDecide(g, "approved")}>
								Approve
							</Button>
						</div>
					</div>
				))}
				{soon.map((d) => (
					<div key={d.id} className="flex items-center justify-between gap-2 border-b border-base-300 py-2.5 last:border-0">
						<div>
							<div className="font-semibold">{d.title}</div>
							<div className="text-xs text-muted">Expires {d.expires_on}</div>
						</div>
						<Badge tone={docStatus(d).tone}>{docStatus(d).label}</Badge>
					</div>
				))}
			</Card>
		</>
	);
};

const TimeSection = ({ employee, month, timeOff }) => {
	const [adding, setAdding] = useState(false);
	const remove = useDeleteTimeOff();
	const thisMonthRows = timeOff.filter((r) => r.absence_date.startsWith(month) && r.status === "approved");
	const requests = groupRequests(timeOff.filter((r) => r.kind === "day_off"));
	return (
		<>
			<Card
				title={`Absences & days off · ${monthLabel(month)}`}
				action={
					<Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
						<Plus className="size-4" aria-hidden /> Add
					</Button>
				}>
				{!thisMonthRows.length && <p className="py-2 text-sm text-muted">None this month.</p>}
				{thisMonthRows.map((r) => (
					<div key={r.id} className="flex items-center justify-between gap-2 border-b border-base-300 py-2.5 last:border-0">
						<div>
							<div className="font-semibold">
								{dayLabel(r.absence_date)} · {r.kind === "absent" ? "absent" : "day-off"}, {lengthLabel(r.points).toLowerCase()}
							</div>
							<div className="text-xs text-muted">
								{r.reason ? `“${r.reason}” · ` : ""}
								{r.deducted ? "taken off pay" : "not taken off pay"}
							</div>
						</div>
						<button type="button" className="btn btn-ghost btn-sm btn-square" aria-label="Remove" onClick={() => remove.mutate(r.id)}>
							<Trash2 className="size-4" aria-hidden />
						</button>
					</div>
				))}
			</Card>
			<Card title="Day-off requests">
				{!requests.length && <p className="py-2 text-sm text-muted">No requests yet.</p>}
				{requests.slice(0, 12).map((g) => (
					<div key={g.key} className="flex items-center justify-between gap-2 border-b border-base-300 py-2.5 last:border-0">
						<div>
							<div className="font-semibold">{requestDates(g)}</div>
							<div className="text-xs text-muted">
								{g.first.status === "declined" && g.first.decline_reason ? `Declined: “${g.first.decline_reason}”` : g.first.reason ? `“${g.first.reason}”` : ""}
							</div>
						</div>
						<Badge tone={STATUS[g.first.status][0]}>{STATUS[g.first.status][1]}</Badge>
					</div>
				))}
			</Card>
			<TimeOffForm open={adding} onOpenChange={setAdding} employeeId={employee.id} />
		</>
	);
};

export const TripsByDay = ({ trips }) => {
	const days = Object.entries(
		trips.reduce((m, t) => {
			const d = toBangkokDateString(new Date(t.created_at));
			(m[d] ??= []).push(t);
			return m;
		}, {})
	).sort((a, b) => b[0].localeCompare(a[0]));
	if (!days.length) return <p className="py-2 text-sm text-muted">No trips this month.</p>;
	return days.map(([d, ts]) => (
		<div key={d} className="flex items-center justify-between gap-2 border-b border-base-300 py-2.5 last:border-0">
			<div>
				<div className="font-semibold">{dayLabel(d)}</div>
				<div className="text-xs text-muted">
					{ts.length} trip{ts.length === 1 ? "" : "s"} · {ts.reduce((n, t) => n + (t.order_count ?? 0), 0)} orders
				</div>
			</div>
			<span className="tabular-nums">{formatBaht(ts.reduce((n, t) => n + Number(t.trip_fee), 0))}</span>
		</div>
	));
};

const AdvanceForm = ({ open, onOpenChange, employeeId }) => {
	const [v, setV] = useState({ amount: "", paidOn: toBangkokDateString(), note: "" });
	const add = useAddAdvance();
	const save = async () => {
		if (!(Number(v.amount) > 0)) return showToast.error("Enter the amount");
		await add.mutateAsync({ employeeId, amount: Number(v.amount), paidOn: v.paidOn, note: v.note });
		setV({ amount: "", paidOn: toBangkokDateString(), note: "" });
		onOpenChange(false);
	};
	return (
		<FormPage
			open={open}
			onOpenChange={onOpenChange}
			title="Record an advance"
			description="It is taken off that month's payslip."
			footer={
				<>
					<Button variant="secondary" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button loading={add.isPending} onClick={save}>
						Save
					</Button>
				</>
			}>
			<Field label="Amount" prefix="฿" inputMode="decimal" value={v.amount} onChange={(e) => setV((s) => ({ ...s, amount: e.target.value }))} />
			<DateField label="Paid on" value={v.paidOn} onChange={(paidOn) => setV((s) => ({ ...s, paidOn }))} />
			<Field label="Note (optional)" value={v.note} onChange={(e) => setV((s) => ({ ...s, note: e.target.value }))} placeholder="e.g. Rent" />
		</FormPage>
	);
};

const MoneySection = ({ employee, month, advances }) => {
	const [adding, setAdding] = useState(false);
	const remove = useDeleteAdvance();
	const payslips = usePersonPayslips(employee.id).data ?? [];
	return (
		<>
			<Card
				title={`Advances · ${monthLabel(month)}`}
				action={
					<Button size="sm" onClick={() => setAdding(true)}>
						<Plus className="size-4" aria-hidden /> Advance
					</Button>
				}>
				{!advances.length && <p className="py-2 text-sm text-muted">None this month.</p>}
				{advances.map((a) => (
					<div key={a.id} className="flex items-center justify-between gap-2 border-b border-base-300 py-2.5 last:border-0">
						<div>
							<div className="font-semibold">{dayLabel(a.paid_on)}</div>
							{a.note && <div className="text-xs text-muted">“{a.note}”</div>}
						</div>
						<span className="flex items-center gap-1">
							<span className="tabular-nums">{formatBaht(a.amount)}</span>
							<button type="button" className="btn btn-ghost btn-sm btn-square" aria-label="Remove advance" onClick={() => remove.mutate(a.id)}>
								<Trash2 className="size-4" aria-hidden />
							</button>
						</span>
					</div>
				))}
			</Card>
			<MistakesRecord employeeId={employee.id} />
			<Card title="Payslips">
				<PayslipList payslips={payslips} canPrint />
			</Card>
			<AdvanceForm open={adding} onOpenChange={setAdding} employeeId={employee.id} />
		</>
	);
};

const AccountSection = ({ employee }) => {
	const accounts = useAccounts().data ?? [];
	const account = accounts.find((a) => a.employee_id === employee.id);
	const runAccount = useRunAccount();
	const update = useUpdateEmployee();
	const [modal, setModal] = useState(null); // "create" | "pin"
	const [confirm, setConfirm] = useState(false);

	const deactivate = async () => {
		// Deactivating stops their sign-in: the PIN account goes; their history stays.
		if (account && !(await runAccount("delete_account", { id: account.id }, null))) return;
		await update.mutateAsync({ id: employee.id, updates: { is_active: false } });
		setConfirm(false);
	};

	return (
		<>
			<Card title="PIN account">
				{account ? (
					<>
						<dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
							<dt className="text-muted">Username</dt>
							<dd className="font-medium">{account.username}</dd>
							<dt className="text-muted">Last sign-in</dt>
							<dd>{account.last_login_at ? new Date(account.last_login_at).toLocaleString("en-GB") : "Never"}</dd>
							<dt className="text-muted">Status</dt>
							<dd>{isLocked(account) ? <Badge tone="error">Locked</Badge> : <Badge tone="success">Can sign in</Badge>}</dd>
						</dl>
						<div className="mt-3 flex flex-wrap gap-2">
							<Button size="sm" variant="secondary" onClick={() => setModal("pin")}>
								Reset PIN
							</Button>
							{isLocked(account) && (
								<Button size="sm" variant="secondary" onClick={() => runAccount("unlock", { id: account.id }, `${account.username} unlocked`)}>
									Unlock
								</Button>
							)}
						</div>
					</>
				) : (
					<>
						<p className="mb-3 text-sm text-muted">No PIN account. They can't sign in.</p>
						{employee.is_active && (
							<Button size="sm" onClick={() => setModal("create")}>
								Create PIN account
							</Button>
						)}
					</>
				)}
			</Card>
			<Card title="Employment">
				{employee.is_active ? (
					<>
						<p className="mb-3 text-sm text-muted">Deactivating hides them from lists and payslips and removes their sign-in. Their history stays.</p>
						{confirm ? (
							<div className="flex gap-2">
								<Button size="sm" variant="secondary" onClick={() => setConfirm(false)}>
									Keep
								</Button>
								<Button size="sm" variant="danger" loading={update.isPending} onClick={deactivate}>
									Yes, deactivate {employee.name}
								</Button>
							</div>
						) : (
							<Button size="sm" variant="danger" onClick={() => setConfirm(true)}>
								Deactivate {employee.name}
							</Button>
						)}
					</>
				) : (
					<>
						<p className="mb-3 text-sm text-muted">Inactive. Reactivate to pay them again; then create a PIN account if they need to sign in.</p>
						<Button size="sm" onClick={() => update.mutate({ id: employee.id, updates: { is_active: true } })}>
							Reactivate
						</Button>
					</>
				)}
			</Card>
			{modal === "create" && (
				<PinAccountModal
					title={`Sign-in for ${employee.name}`}
					askUsername
					pinOptional={!!employee.birthday}
					onClose={() => setModal(null)}
					onSubmit={({ username, pin }) => runAccount("link_employee", { employee_id: employee.id, username, pin }, `Sign-in created: ${username}`)}
				/>
			)}
			{modal === "pin" && (
				<PinAccountModal
					title={`New PIN for ${account.username}`}
					onClose={() => setModal(null)}
					onSubmit={({ pin }) => runAccount("set_pin", { id: account.id, pin }, "PIN reset. They must change it at next sign-in.")}
				/>
			)}
		</>
	);
};

// ── The page ──
const EmployeeProfile = () => {
	const { employeeId } = useParams({ strict: false });
	const month = thisMonth();
	const q = useEmployee(employeeId);
	const employee = q.data;
	const photos = usePhotoUrls([employee?.photo_path]);
	const docs = useDocuments(employeeId).data ?? [];
	const timeOff = usePersonTimeOff(employeeId).data ?? [];
	const trips = usePayTrips(month, employeeId).data ?? [];
	const advances = useAdvances(month, employeeId).data ?? [];
	const draft = usePayDrafts(month).rows.find((r) => r.employee.id === employeeId);
	const upload = useUploadPhoto();
	const [section, setSection] = useState("overview");
	const [editing, setEditing] = useState(false);
	const [deciding, setDeciding] = useState(null);

	if (q.isError) return <ErrorState title="Couldn't load this employee" onRetry={q.refetch} />;
	if (!employee) return <Skeleton lines={6} />;
	const bd = birthdayIn(employee.birthday);

	return (
		<div className="pb-10">
			<Link to="/employees" className="mb-3 inline-flex items-center gap-1 text-sm text-muted">
				<ChevronLeft className="size-4" aria-hidden /> Employees
			</Link>
			<div className="grid items-start gap-4 lg:grid-cols-[320px_1fr]">
				<section className="rounded-box bg-base-100 p-5 shadow-card lg:sticky lg:top-4">
					<label className="relative mx-auto mb-3 block w-fit cursor-pointer">
						<Avatar person={employee} url={photos[employee.photo_path]} size="lg" ring={bd === 0} />
						<span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border border-base-300 bg-base-100">
							<Pencil className="size-3.5" aria-hidden />
						</span>
						<span className="sr-only">Change photo</span>
						<input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && upload.mutate({ id: employee.id, file: e.target.files[0] })} />
					</label>
					<h2 className="text-center text-xl font-bold">{employee.name}</h2>
					<p className="mb-3 text-center text-muted">{employee.position || "—"}</p>
					{bd === 0 && <BirthdayBanner people={[employee]} note={ageOn(employee.birthday) ? `turns ${ageOn(employee.birthday)}` : null} className="justify-center text-sm" />}
					<div className="mb-4 flex justify-center gap-1.5">
						{employee.is_active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}
						<Badge>Since {new Date(`${employee.hire_date}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</Badge>
					</div>
					<dl className="grid grid-cols-[90px_1fr] gap-x-3 gap-y-2 text-[13px]">
						<dt className="text-muted">Phone</dt>
						<dd className="font-medium">{employee.phone}</dd>
						<dt className="text-muted">Shift</dt>
						<dd className="font-medium tabular-nums">{shiftText(employee) ?? "—"}</dd>
						<dt className="text-muted">Pay</dt>
						<dd className="font-medium tabular-nums">{payText(employee)}</dd>
						<dt className="text-muted">Birthday</dt>
						<dd className="font-medium">{employee.birthday ?? "—"}</dd>
						<dt className="text-muted">Hire date</dt>
						<dd className="font-medium">{employee.hire_date}</dd>
						<dt className="text-muted">Paid by</dt>
						<dd className="font-medium">{employee.bank_name && employee.bank_account ? `${employee.bank_name} ${maskAccount(employee.bank_account)}` : "Cash"}</dd>
						{employee.address && (
							<>
								<dt className="text-muted">Address</dt>
								<dd className="font-medium">{employee.address}</dd>
							</>
						)}
					</dl>
					<Button block variant="outline" className="mt-4" onClick={() => setEditing(true)}>
						Edit details
					</Button>
				</section>

				<div className="min-w-0">
					{/* One word each, room around them; on narrow screens it scrolls sideways with no scroll bar. */}
					<div className="mb-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
						<Segmented options={SECTIONS} value={section} onChange={setSection} className="w-max min-w-full gap-1 [&>button]:whitespace-nowrap [&>button]:px-4" />
					</div>
					{section === "overview" && (
						<Overview month={month} timeOff={timeOff} docs={docs} trips={trips} advances={advances} draft={draft} onDecide={(g, d) => setDeciding({ g, d })} />
					)}
					{section === "documents" && (
						<Card title="Documents">
							<DocumentsList employeeId={employee.id} documents={docs} canUpload />
						</Card>
					)}
					{section === "time" && (
						<>
							<TimeSection employee={employee} month={month} timeOff={timeOff} />
							<LatenessRecord person={employee} url={photos[employee.photo_path]} />
						</>
					)}
					{section === "trips" && (
						<Card title={`Trips · ${monthLabel(month)}`} action={<span className="text-sm text-muted tabular-nums">{trips.length} trips · {formatBaht(trips.reduce((n, t) => n + Number(t.trip_fee), 0))}</span>}>
							<TripsByDay trips={trips} />
						</Card>
					)}
					{section === "money" && <MoneySection employee={employee} month={month} advances={advances} />}
					{section === "account" && <AccountSection employee={employee} />}
				</div>
			</div>
			<EmployeeForm open={editing} onOpenChange={setEditing} employee={employee} photoUrl={photos[employee.photo_path]} />
			{deciding && <DecideDialog group={deciding.g} decision={deciding.d} name={employee.name} onClose={() => setDeciding(null)} />}
		</div>
	);
};

export default EmployeeProfile;
