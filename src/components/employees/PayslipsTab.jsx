import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMarkPaid, usePhotoUrls } from "../../queries/employees";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { Avatar } from "./Avatar";
import PayslipEditor from "./PayslipEditor";
import { copyAccount, STATUS, statusOf } from "./payslipStatus";
import { usePayDrafts } from "./usePayDrafts";
import { maskAccount, monthLabel, shiftMonth, thisMonth } from "./employeeLogic";
import { cashNotes } from "../../utils/payslip";
import { formatBaht } from "../../utils/money";

const netOf = (r) => Number(r.payslip?.net ?? r.slip.net);
const methodOf = (r) => r.payslip?.pay_method ?? r.slip.payMethod;
const Card = ({ label, value, children }) => (
	<div className="rounded-box bg-base-100 p-4 shadow-card">
		<div className="text-xs text-muted">{label}</div>
		<div className="text-2xl font-bold tabular-nums">{value}</div>
		<div className="text-[13px] text-muted">{children}</div>
	</div>
);

const PayslipsTab = () => {
	const [month, setMonth] = useState(thisMonth);
	const [editing, setEditing] = useState(null); // employee id
	const [checking, setChecking] = useState(false);
	const [paying, setPaying] = useState(null);
	const { rows, isPending, isError, refetch } = usePayDrafts(month);
	const photos = usePhotoUrls(rows.map((r) => r.employee.photo_path));
	const markPaid = useMarkPaid();

	const drafts = rows.filter((r) => !r.payslip);
	const bank = rows.filter((r) => methodOf(r) === "bank");
	const cash = rows.filter((r) => methodOf(r) === "cash");
	const cashTotal = cash.reduce((n, r) => n + netOf(r), 0);
	const { notes, coins } = cashNotes(cashTotal);
	const open = rows.find((r) => r.employee.id === (checking ? drafts[0]?.employee.id : editing));

	const pay = async () => {
		await markPaid.mutateAsync(paying.payslip.id);
		setPaying(null);
	};

	return (
		<>
			<div className="mb-3 flex flex-col gap-2.5 rounded-box bg-base-100 p-2.5 shadow-card sm:flex-row sm:items-center sm:justify-between">
				<div className="flex items-center justify-between gap-2">
					<button type="button" className="btn btn-sm btn-square btn-outline border-base-300" aria-label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
						<ChevronLeft className="size-4" aria-hidden />
					</button>
					<b className="min-w-36 text-center">{monthLabel(month)}</b>
					<button type="button" className="btn btn-sm btn-square btn-outline border-base-300" aria-label="Next month" disabled={month >= thisMonth()} onClick={() => setMonth((m) => shiftMonth(m, 1))}>
						<ChevronRight className="size-4" aria-hidden />
					</button>
				</div>
				<Button disabled={!drafts.length} onClick={() => setChecking(true)}>
					{drafts.length ? `Check drafts · ${drafts.length} left` : "All generated"}
				</Button>
			</div>

			{isError ? (
				<ErrorState title="Couldn't load payslips" onRetry={refetch} />
			) : isPending ? (
				<div className="rounded-box bg-base-100 shadow-card">
					<SkeletonRows count={5} />
				</div>
			) : (
				<>
					<div className="mb-4 grid gap-2.5 md:grid-cols-3">
						<Card label="Total to pay" value={formatBaht(rows.reduce((n, r) => n + netOf(r), 0))}>
							{rows.length} people · {rows.length - drafts.length} of {rows.length} generated
						</Card>
						<Card label="Bank transfers" value={formatBaht(bank.reduce((n, r) => n + netOf(r), 0))}>
							{bank.length} {bank.length === 1 ? "person" : "people"}
						</Card>
						<Card label="Withdraw from the ATM" value={formatBaht(cashTotal)}>
							{cash.length} {cash.length === 1 ? "person" : "people"} in cash{drafts.length ? " · final once all are generated" : ""}
							{cashTotal > 0 && (
								<span className="mt-1.5 flex flex-wrap gap-1">
									{notes
										.filter(([, n]) => n)
										.map(([v, n]) => (
											<span key={v} className="rounded-md bg-base-200 px-1.5 py-0.5 text-xs tabular-nums text-base-content">
												{n} × ฿{v.toLocaleString()}
											</span>
										))}
									{coins > 0 && <span className="rounded-md bg-base-200 px-1.5 py-0.5 text-xs tabular-nums text-base-content">฿{coins} coins</span>}
								</span>
							)}
						</Card>
					</div>

					<div className="overflow-hidden rounded-box bg-base-100 shadow-card">
						{!rows.length ? (
							<p className="p-6 text-center text-sm text-muted">Nobody to pay this month.</p>
						) : (
							rows.map((r) => {
								const st = statusOf(r);
								const e = r.employee;
								const isBank = methodOf(r) === "bank";
								return (
									<div key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-base-300 px-4 py-3 last:border-0">
										<button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEditing(e.id)}>
											<Avatar person={e} url={photos[e.photo_path]} size="sm" />
											<span className="min-w-0">
												<span className="block truncate font-semibold">{e.name}</span>
												<span className="block text-xs text-muted">{isBank ? `${e.bank_name} ${maskAccount(e.bank_account)}` : "Cash"}</span>
											</span>
										</button>
										<span className="flex flex-wrap items-center gap-1">
											<Badge tone={STATUS[st][0]}>{STATUS[st][1]}</Badge>
											{r.stale && st !== "draft" && <Badge tone="warning">Changed since generated</Badge>}
										</span>
										<b className="w-24 text-right tabular-nums">{formatBaht(netOf(r))}</b>
										<span className="flex gap-1.5 max-sm:w-full max-sm:[&>*]:flex-1">
											{st === "draft" && (
												<Button size="sm" onClick={() => setEditing(e.id)}>
													Check & generate
												</Button>
											)}
											{st === "generated" && isBank && (
												<Button size="sm" variant="secondary" onClick={() => copyAccount(e)}>
													Copy account
												</Button>
											)}
											{st === "generated" && (
												<Button size="sm" onClick={() => setPaying(r)}>
													Mark paid
												</Button>
											)}
											{st === "paid" && (
												<a className="btn btn-sm btn-outline border-base-300" href={`/payslips/${r.payslip.id}`} target="_blank" rel="noreferrer">
													PDF
												</a>
											)}
										</span>
									</div>
								);
							})
						)}
					</div>
				</>
			)}

			{open && (
				<PayslipEditor
					row={open}
					month={month}
					onOpenChange={(o) => !o && (setEditing(null), setChecking(false))}
					onDone={() => (checking ? drafts.length <= 1 && setChecking(false) : setEditing(null))}
				/>
			)}
			{paying && (
				<Sheet
					open
					onOpenChange={(o) => !o && setPaying(null)}
					title={`Mark ${paying.employee.name} paid?`}
					description={`${formatBaht(paying.payslip.net)} · ${paying.payslip.pay_method === "bank" ? "bank transfer" : "cash"}`}
					footer={
						<>
							<Button variant="secondary" onClick={() => setPaying(null)}>
								Cancel
							</Button>
							<Button loading={markPaid.isPending} onClick={pay}>
								Mark paid
							</Button>
						</>
					}>
					<p className="text-sm">Their trips for {monthLabel(month)} are then deleted. The payslip keeps the trip count, orders and fee.</p>
				</Sheet>
			)}
		</>
	);
};

export default PayslipsTab;
