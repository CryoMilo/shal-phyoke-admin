import { useState } from "react";
import { Button } from "../components/ui/Button";
import { Segmented } from "../components/ui/Segmented";
import { ChoiceTile } from "../components/ui/ChoiceTile";
import { ListRow } from "../components/ui/ListRow";
import { Badge } from "../components/ui/Badge";
import { Money } from "../components/ui/Money";
import { Field, MoneyInput } from "../components/ui/Field";
import { Sheet } from "../components/ui/Sheet";
import { Skeleton, SkeletonRows } from "../components/ui/Skeleton";
import { ErrorState } from "../components/ui/ErrorState";
import { DatePicker } from "../components/ui/DatePicker";
import { showToast } from "../utils/toastUtils";
import { formatBaht } from "../utils/money";

const Block = ({ title, children }) => (
	<section className="bg-base-100 rounded-[14px] shadow-card p-4">
		<h2 className="text-[11px] font-semibold uppercase tracking-wide text-muted mb-3">{title}</h2>
		{children}
	</section>
);

const ORDER_TYPES = [
	{ value: "dine_in", label: "Dine in" },
	{ value: "takeaway", label: "Takeaway" },
	{ value: "delivery", label: "Delivery" },
];
const EXTRAS = ["Extra egg", "Less spicy", "No onion", "Takeaway box"];
const TOTAL = 385;

// Admin-only page (not in the sidebar) to check every building block on a phone.
export default function UiPreview() {
	const [type, setType] = useState("dine_in");
	const [extras, setExtras] = useState(["Extra egg"]);
	const [loading, setLoading] = useState(false);
	const [day, setDay] = useState(new Date());
	const [hire, setHire] = useState(new Date());
	const [month, setMonth] = useState(new Date());
	const [payOpen, setPayOpen] = useState(false);
	const [method, setMethod] = useState("cash");
	const [received, setReceived] = useState("500");
	const change = Number(received) - TOTAL;

	return (
		<div className="max-w-3xl mx-auto grid gap-4 pb-10">
			<h1 className="text-xl font-semibold">UI kit</h1>
			<p className="text-sm text-muted -mt-2">
				Check on a phone: open the payment sheet, tap Received, the Paid button must stay above the keyboard.
			</p>

			<Block title="Payment sheet">
				<Button block onClick={() => setPayOpen(true)}>
					Take payment
				</Button>
				<Sheet
					open={payOpen}
					onOpenChange={setPayOpen}
					title="Take payment"
					description="Order #142 · Table 4"
					footer={
						<>
							<Button variant="secondary" onClick={() => setPayOpen(false)}>
								Cancel
							</Button>
							<Button
								onClick={() => {
									setPayOpen(false);
									showToast.success("Order #142 paid");
								}}>
								Paid
							</Button>
						</>
					}>
					<p className="text-center text-[40px] font-bold tracking-tight tabular-nums my-2">{formatBaht(TOTAL)}</p>
					<Segmented
						options={[
							{ value: "cash", label: "Cash" },
							{ value: "qr", label: "QR" },
						]}
						value={method}
						onChange={setMethod}
						className="mb-3"
					/>
					{method === "cash" && (
						<>
							<MoneyInput label="Received" value={received} onChange={(e) => setReceived(e.target.value)} />
							<div className="bg-base-200 rounded-xl px-3 text-[13px]">
								<ListRow title="Change" value={<Money value={change > 0 ? change : 0} />} />
							</div>
						</>
					)}
				</Sheet>
			</Block>

			<Block title="Buttons">
				<div className="flex flex-wrap gap-2">
					<Button loading={loading} onClick={() => (setLoading(true), setTimeout(() => setLoading(false), 1500))}>
						Paid
					</Button>
					<Button variant="secondary">Cancel</Button>
					<Button variant="danger">Delete order</Button>
					<Button variant="outline">Print again</Button>
					<Button variant="ghost">Ghost</Button>
					<Button size="sm">+ Add</Button>
					<Button size="sm" variant="secondary">
						Edit
					</Button>
					<Button disabled>Disabled</Button>
				</div>
			</Block>

			<Block title="Choice tiles and switcher">
				<div className="flex flex-wrap gap-2 mb-4">
					{EXTRAS.map((e) => (
						<ChoiceTile
							key={e}
							selected={extras.includes(e)}
							onToggle={(on) => setExtras((xs) => (on ? [...xs, e] : xs.filter((x) => x !== e)))}>
							{e}
						</ChoiceTile>
					))}
				</div>
				<Segmented options={ORDER_TYPES} value={type} onChange={setType} />
			</Block>

			<Block title="Form fields">
				<Field label="Item name" defaultValue="Mohinga" />
				<MoneyInput label="Price" defaultValue="65" />
				<Field label="Phone" defaultValue="09 12" error="Enter a full phone number" />
				<Field label="Note" hint="Shown on the kitchen ticket" placeholder="Optional" />
				<DatePicker variant="field" label="Hire date" value={hire} onChange={setHire} />
			</Block>

			<Block title="Date pickers (page bars)">
				<div className="grid gap-3">
					<DatePicker value={day} onChange={setDay} />
					<DatePicker mode="month" maxDate={null} value={month} onChange={setMonth} />
				</div>
			</Block>

			<Block title="List rows">
				<ListRow
					title="#142 · Table 4"
					subtitle="3 items · 12:41"
					value={<Money value={385} />}
					badge={<Badge tone="warning">Cooking</Badge>}
					onClick={() => showToast.info("Opened #142")}
				/>
				<ListRow title="#141 · Takeaway" subtitle="1 item · 12:38" value={<Money value={65} />} badge={<Badge tone="success">Paid</Badge>} />
				<ListRow title="#140 · Delivery" subtitle="Ko Aung · 12:30" value={<Money value={220.5} />} badge={<Badge>Done</Badge>} />
				<ListRow title="#139 · Refund" subtitle="12:10" value={<Money value={-120} />} badge={<Badge tone="error">Refunded</Badge>} />
			</Block>

			<Block title="Loading and errors">
				<Skeleton lines={3} />
				<SkeletonRows count={2} className="mb-4" />
				<ErrorState title="Couldn't load orders" onRetry={() => showToast.info("Retrying")} />
			</Block>

			<Block title="Toasts">
				<div className="flex flex-wrap gap-2">
					<Button size="sm" variant="secondary" onClick={() => showToast.success("Order #142 sent to kitchen")}>
						Success
					</Button>
					<Button size="sm" variant="secondary" onClick={() => showToast.error("Payment didn't go through. Try again.")}>
						Error
					</Button>
				</div>
			</Block>
		</div>
	);
}
