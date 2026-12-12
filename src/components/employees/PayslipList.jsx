import { Link } from "@tanstack/react-router";
import { monthLabel } from "./employeeLogic";
import { formatBaht } from "../../utils/money";

// A person's payslips, each opening the printable Burmese payslip.
const PayslipList = ({ payslips, emptyText = "No payslips yet." }) =>
	!payslips.length ? (
		<p className="py-2 text-sm text-muted">{emptyText}</p>
	) : (
		payslips.map((p) => (
			<div key={p.id} className="flex items-center justify-between gap-2 border-b border-base-300 py-2.5 last:border-0">
				<div>
					<div className="font-semibold">{monthLabel(p.month.slice(0, 7))}</div>
					<div className="text-xs text-muted">
						{p.status === "paid" ? `Paid ${p.paid_at?.slice(0, 10)}` : "Generated, not paid yet"} · {p.pay_method === "bank" ? "transfer" : "cash"}
					</div>
				</div>
				<div className="flex items-center gap-2">
					<span className="tabular-nums">{formatBaht(p.net)}</span>
					<Link to="/payslips/$payslipId" params={{ payslipId: p.id }} target="_blank" className="btn btn-sm btn-outline border-base-300">
						PDF
					</Link>
				</div>
			</div>
		))
	);

export default PayslipList;
