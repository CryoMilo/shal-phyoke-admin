import { useNavigate, useSearch } from "@tanstack/react-router";
import { useWaitingTimeOff } from "../queries/employees";
import { useLateness } from "../queries/penalties";
import { toDecide, toDo } from "../components/penalties/lateLogic";
import { toBangkokDateString } from "../utils/dateUtils";
import { useMissingOut, useWaitingCheckIns } from "../queries/checkIns";
import StaffTab from "../components/employees/StaffTab";
import TimeOffTab from "../components/employees/TimeOffTab";
import CheckInsTab from "../components/checkIns/CheckInsTab";
import MistakesTab from "../components/penalties/MistakesTab";
import TripsTab from "../components/employees/TripsTab";
import PayslipsTab from "../components/employees/PayslipsTab";
import { groupRequests } from "../components/employees/employeeLogic";

const TABS = [
	{ value: "staff", label: "Staff", Tab: StaffTab },
	{ value: "time-off", label: "Time off", Tab: TimeOffTab },
	{ value: "check-ins", label: "Check-ins", Tab: CheckInsTab },
	{ value: "mistakes", label: "Mistakes", Tab: MistakesTab },
	{ value: "trips", label: "Trips", Tab: TripsTab },
	{ value: "payslips", label: "Payslips", Tab: PayslipsTab },
];

// Employees (admins): the tab lives in the URL (?tab=trips) so old links and Back land on it.
const Employees = () => {
	const { tab } = useSearch({ strict: false });
	const navigate = useNavigate();
	const current = TABS.find((t) => t.value === tab) ?? TABS[0];
	const late = useLateness().data?.people ?? [];
	const today = toBangkokDateString();
	const waiting = {
		"time-off": groupRequests(useWaitingTimeOff().data ?? []).length,
		"check-ins": (useWaitingCheckIns().data?.length ?? 0) + (useMissingOut().data?.length ?? 0) + toDo(late, today).length + toDecide(late, today).length,
	};
	const { Tab } = current;
	return (
		<div className="pb-10">
			<div role="tablist" aria-label="Employees" className="mb-4 flex gap-1 overflow-x-auto border-b border-base-300 [scrollbar-width:none]">
				{TABS.map((t) => (
					<button
						key={t.value}
						type="button"
						role="tab"
						aria-selected={t === current}
						onClick={() => navigate({ to: "/employees", search: t.value === "staff" ? {} : { tab: t.value }, replace: true })}
						className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-[15px] ${
							t === current ? "border-base-content font-semibold" : "border-transparent text-muted"
						}`}>
						{t.label}
						{waiting[t.value] > 0 && <span className="badge badge-sm border-0 bg-warning/30 font-semibold text-warning-content">{waiting[t.value]}</span>}
					</button>
				))}
			</div>
			<Tab />
		</div>
	);
};

export default Employees;
