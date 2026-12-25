import { useState } from "react";
import { ChevronRight, Pencil } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useMyEmployee, useStaffDirectory, usePhotoUrls, usePersonTimeOff, usePayTrips, useDocuments, usePersonPayslips, useUploadPhoto } from "../queries/employees";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { ErrorState } from "../components/ui/ErrorState";
import { Skeleton } from "../components/ui/Skeleton";
import { Avatar } from "../components/employees/Avatar";
import { BirthdayBanner } from "../components/employees/BirthdayBanner";
import DocumentsList from "../components/employees/DocumentsList";
import TimeOffForm from "../components/employees/TimeOffForm";
import ChangePinModal from "../components/accounts/ChangePinModal";
import PayslipList from "../components/employees/PayslipList";
import TodayCard from "../components/checkIns/TodayCard";
import MyLateness from "../components/penalties/MyLateness";
import { groupRequests, maskAccount, requestDates, shiftText, thisMonth } from "../components/employees/employeeLogic";
import { formatBaht } from "../utils/money";

const Card = ({ title, action, children }) => (
	<section className="mb-3 rounded-box bg-base-100 p-4 shadow-card">
		{title && (
			<div className="mb-2 flex items-center justify-between gap-2">
				<h3 className="text-[15px] font-semibold">{title}</h3>
				{action}
			</div>
		)}
		{children}
	</section>
);
const STATUS = { waiting: ["warning", "Waiting"], approved: ["success", "Approved"], declined: ["neutral", "Declined"] };
const short = (month) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short" });

// Staff: their own profile (only their own rows reach them; the database enforces it).
const MyProfile = () => {
	const { signOut, adoptSession } = useAuth();
	const month = thisMonth();
	const q = useMyEmployee();
	const me = q.data;
	const id = me?.id ?? null;
	const photos = usePhotoUrls([me?.photo_path]);
	const birthdays = (useStaffDirectory().data ?? []).filter((p) => p.birthday_today && p.id !== id && p.is_active);
	const timeOff = usePersonTimeOff(id).data ?? [];
	const trips = usePayTrips(month, id).data ?? [];
	const docs = useDocuments(id).data ?? [];
	const payslips = usePersonPayslips(id).data ?? [];
	const upload = useUploadPhoto();
	const [asking, setAsking] = useState(false);
	const [changingPin, setChangingPin] = useState(false);

	const pinAndLogout = (
		<Card>
			<button type="button" className="flex w-full items-center justify-between py-2 text-left font-medium" onClick={() => setChangingPin(true)}>
				Change PIN <ChevronRight className="size-4 text-muted" aria-hidden />
			</button>
			<button type="button" className="w-full border-t border-base-300 py-2 text-left font-medium text-error-content" onClick={() => signOut()}>
				Log out
			</button>
		</Card>
	);
	const pinModal = changingPin && <ChangePinModal onClose={() => setChangingPin(false)} onChanged={adoptSession} />;

	if (q.isError) return <ErrorState title="Couldn't load your profile" onRetry={q.refetch} />;
	if (q.isPending) return <Skeleton lines={6} />;
	if (!me)
		return (
			<div className="mx-auto max-w-xl">
				<p className="mb-3 text-sm text-muted">This sign-in isn't linked to an employee yet. Ask the shop.</p>
				{pinAndLogout}
				{pinModal}
			</div>
		);

	const monthOff = timeOff.filter((r) => r.absence_date.startsWith(month) && r.status === "approved");
	const requests = groupRequests(timeOff.filter((r) => r.kind === "day_off"));
	return (
		<div className="mx-auto max-w-xl pb-10">
			<BirthdayBanner people={birthdays} note="say happy birthday!" />
			<Card>
				<div className="flex items-center gap-4">
					<label className="relative cursor-pointer">
						<Avatar person={me} url={photos[me.photo_path]} size="lg" />
						<span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border border-base-300 bg-base-100">
							<Pencil className="size-3.5" aria-hidden />
						</span>
						<span className="sr-only">Change my photo</span>
						<input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && upload.mutate({ id: me.id, file: e.target.files[0], own: true })} />
					</label>
					<div className="min-w-0">
						<h2 className="text-xl font-bold">{me.name}</h2>
						<p className="text-muted">{[me.position, shiftText(me)].filter(Boolean).join(" · ")}</p>
						<div className="mt-1.5 flex flex-wrap gap-1.5">
							<Badge>Since {new Date(`${me.hire_date}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</Badge>
							<Badge tone={monthOff.length ? "neutral" : "success"}>
								{monthOff.length} absence{monthOff.length === 1 ? "" : "s"} this month
							</Badge>
						</div>
					</div>
				</div>
			</Card>
			<TodayCard myId={id} />
			<MyLateness />

			<div className="mb-3 grid grid-cols-3 gap-2.5">
				{[
					[`Trips · ${short(month)}`, trips.length],
					[`Trip fees · ${short(month)}`, formatBaht(trips.reduce((n, t) => n + Number(t.trip_fee), 0))],
					[`Days off · ${short(month)}`, monthOff.reduce((n, r) => n + Number(r.points), 0)],
				].map(([label, value]) => (
					<div key={label} className="rounded-box bg-base-100 p-3 shadow-card">
						<div className="text-xs text-muted">{label}</div>
						<div className="text-lg font-bold tabular-nums">{value}</div>
					</div>
				))}
			</div>

			<Card
				title="Time off"
				action={
					<Button size="sm" onClick={() => setAsking(true)}>
						Ask for a day off
					</Button>
				}>
				{!requests.length && <p className="py-2 text-sm text-muted">No requests yet.</p>}
				{requests.slice(0, 10).map((g) => (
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

			<Card title="My documents">
				<DocumentsList employeeId={me.id} documents={docs} emptyText="No documents on file." />
				<p className="mt-1 text-xs text-muted">Renewed a document? Give the new copy to the shop to upload.</p>
			</Card>

			<Card title="My payslips">
				<PayslipList payslips={payslips} emptyText="No paid payslips yet." />
			</Card>

			<Card title="My details">
				<dl className="grid grid-cols-[90px_1fr] gap-x-3 gap-y-2 text-sm">
					<dt className="text-muted">Phone</dt>
					<dd>{me.phone}</dd>
					<dt className="text-muted">Birthday</dt>
					<dd>{me.birthday ?? "—"}</dd>
					<dt className="text-muted">Shift</dt>
					<dd>{shiftText(me) ?? "—"}</dd>
					<dt className="text-muted">Bank</dt>
					<dd>{me.bank_name && me.bank_account ? `${me.bank_name} ${maskAccount(me.bank_account)}` : "Cash"}</dd>
				</dl>
				<p className="mt-2 text-xs text-muted">Something wrong? Tell the shop to change it.</p>
			</Card>

			{pinAndLogout}
			<TimeOffForm open={asking} onOpenChange={setAsking} mode="request" employeeId={me.id} />
			{pinModal}
		</div>
	);
};

export default MyProfile;
