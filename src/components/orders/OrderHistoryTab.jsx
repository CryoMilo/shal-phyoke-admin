// components/OrderHistoryTab.jsx
import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "../../services/supabase";
import {
	Search,
	Clock,
	CheckCircle2,
	Eye,
	XCircle,
	Phone,
	MapPin,
	Building2,
	RefreshCw,
} from "lucide-react";
import PrintKitchenTicketButton from "./PrintKitchenTicketButton";
import { showToast } from "../../utils/toastUtils";
import {
	getBangkokDayRange,
	toBangkokDateString,
} from "../../utils/dateUtils";
import BangkokDatePicker from "../common/BangkokDatePicker";
import CopyableText from "../common/CopyableText";
import { ORDER_SELECT, itemLines } from "../../utils/orderLines";

const PAGE_SIZE = 50;

const STATUS_FILTERS = [
	{ id: "all", label: "All" },
	{ id: "completed", label: "Completed" },
	{ id: "cancelled", label: "Cancelled" },
	{ id: "refunded", label: "Refunded" },
];

const OrderHistoryTab = () => {
	const [orders, setOrders] = useState([]);
	const [loading, setLoading] = useState(true);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const [searchTerm, setSearchTerm] = useState("");
	const [statusFilter, setStatusFilter] = useState("all");
	const [selectedOrder, setSelectedOrder] = useState(null);
	const [selectedDate, setSelectedDate] = useState(new Date());
	const [pages, setPages] = useState(1);
	const [hasMore, setHasMore] = useState(false);

	const isTodaySelected =
		toBangkokDateString(selectedDate) === toBangkokDateString(new Date());

	// Loads the first `pageCount` pages of 50 for the selected Bangkok day.
	const fetchHistory = async (isManual = false, pageCount = pages) => {
		try {
			if (isManual) {
				setIsRefreshing(true);
			} else {
				setLoading(true);
			}
			const { start, end } = getBangkokDayRange(selectedDate);

			const { data, error } = await supabase
				.from("orders")
				.select(ORDER_SELECT)
				.in("pos_order_status", ["completed", "cancelled"])
				.gte("created_at", start)
				.lte("created_at", end)
				.order("created_at", { ascending: false })
				.range(0, pageCount * PAGE_SIZE - 1);

			if (error) throw error;
			setHasMore((data || []).length === pageCount * PAGE_SIZE);
			// Screen label only: a refund is stored as cancelled + payment_status refunded (Phase 3).
			setOrders(
				(data || []).map((o) =>
					o.payment_status === "refunded" ? { ...o, pos_order_status: "refunded" } : o
				)
			);
		} catch (error) {
			console.error("Error fetching history:", error);
			showToast.error("Failed to load order history");
		} finally {
			setLoading(false);
			setIsRefreshing(false);
		}
	};

	useEffect(() => {
		setPages(1);
		fetchHistory(false, 1);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectedDate]);

	// Search and the status filter run on loaded rows, so while either is on load the whole day
	// (1000 rows, the old tab's limit; busiest day so far: 159 orders).
	const filtering = searchTerm.trim() !== "" || statusFilter !== "all";
	useEffect(() => {
		if (!filtering || !hasMore) return;
		const all = 1000 / PAGE_SIZE;
		setPages(all);
		fetchHistory(true, all);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [filtering, hasMore]);

	const loadMore = () => {
		setPages(pages + 1);
		fetchHistory(true, pages + 1);
	};

	const filteredOrders = useMemo(() => {
		return orders.filter((o) => {
			const matchesStatus =
				statusFilter === "all" || o.pos_order_status === statusFilter;
			const matchesSearch =
				o.order_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
				o.customer_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
				o.table_number?.toString().includes(searchTerm);

			return matchesStatus && matchesSearch;
		});
	}, [orders, searchTerm, statusFilter]);

	return (
		<div className="space-y-4">
			{/* Single-line Compact Header */}
			<div className="flex flex-wrap items-center justify-between gap-3">
				{/* Left: Title + Status Filters */}
				<div className="flex items-center gap-3 flex-wrap">
					<div className="flex items-center gap-2">
						<h2 className="text-lg font-bold whitespace-nowrap">Order History</h2>
						{!isTodaySelected && (
							<span className="badge badge-xs badge-warning font-semibold">Past</span>
						)}
					</div>

					{/* Status Filter Dropdown */}
					<select
						className="select select-bordered select-sm text-xs font-semibold bg-base-100"
						value={statusFilter}
						onChange={(e) => setStatusFilter(e.target.value)}>
						{STATUS_FILTERS.map(({ id, label }) => (
							<option key={id} value={id}>
								{id === "all" ? "All Status" : label}
							</option>
						))}
					</select>
				</div>

				{/* Right: Search + Date Picker + Refresh */}
				<div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
					<div className="relative w-40 sm:w-52">
						<Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-50" />
						<input
							type="text"
							placeholder="Search order, name..."
							className="input input-bordered input-sm w-full pl-8 text-xs"
							value={searchTerm}
							onChange={(e) => setSearchTerm(e.target.value)}
						/>
					</div>

					<BangkokDatePicker
						value={selectedDate}
						onChange={setSelectedDate}
						className="!p-1 !rounded-lg"
					/>

					<button
						type="button"
						onClick={() => fetchHistory(true)}
						disabled={isRefreshing || loading}
						className="btn btn-ghost btn-sm btn-square border border-base-300 hover:bg-base-200"
						title="Refresh Order History">
						<RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-primary" : ""}`} />
					</button>
				</div>
			</div>

			{/* Table Card */}
			<div className="card bg-base-100 border border-base-300 shadow-sm overflow-hidden">
				<div className="overflow-x-auto">
					<table className="table table-sm w-full">
						<thead className="bg-base-200/50">
							<tr>
								<th className="font-bold">Order</th>
								<th className="font-bold">Table/Type</th>
								<th className="font-bold">Customer</th>
								<th className="font-bold">Total</th>
								<th className="font-bold">Payment</th>
								<th className="font-bold">Status</th>
								<th className="font-bold">Time</th>
								<th className="font-bold text-right">Actions</th>
							</tr>
						</thead>
						<tbody>
							{loading ? (
								<tr>
									<td colSpan="8" className="text-center py-10">
										<span className="loading loading-spinner loading-md"></span>
									</td>
								</tr>
							) : filteredOrders.length > 0 ? (
								filteredOrders.map((order) => (
									<tr
										key={order.id}
										className="hover:bg-base-200/30 transition-colors">
										<td className="font-mono font-bold text-[10px]">
											#{order.order_number?.slice(-6) || order.id.slice(0, 4)}
										</td>
										<td>
											<div className="flex items-center gap-2">
												<span
													className={`badge badge-xs font-bold ${
														order.order_type === "dine_in"
															? "badge-primary"
															: "badge-secondary"
													}`}>
													{order.order_type === "dine_in" ? "DINE" : "TA"}
												</span>
												{order.table_number && (
													<span className="font-bold text-sm">
														T-{order.table_number}
													</span>
												)}
											</div>
										</td>
										<td>
											<span className="text-sm">
												{order.customer_name || "—"}
											</span>
										</td>
										<td className="font-bold">฿{order.total_amount}</td>
										<td>
											<span
												className={`badge badge-outline badge-xs font-bold uppercase p-2 ${
													order.pos_order_status === "cancelled" ||
													order.pos_order_status === "refunded"
														? "badge-ghost opacity-50"
														: "badge-success"
												}`}>
												{order.payment_method ||
													(order.pos_order_status === "cancelled" ||
													order.pos_order_status === "refunded"
														? "N/A"
														: "Paid")}
											</span>
										</td>
										<td>
											<span
												className={`badge badge-xs font-bold uppercase ${
													order.pos_order_status === "cancelled"
														? "badge-error"
														: order.pos_order_status === "refunded"
														? "badge-warning"
														: "badge-success"
												}`}>
												{order.pos_order_status}
											</span>
										</td>
										<td>
											<div className="text-[10px] opacity-60">
												{new Date(order.created_at).toLocaleTimeString([], {
													hour: "2-digit",
													minute: "2-digit",
												})}
											</div>
										</td>
										<td className="text-right">
											<button
												className="btn btn-ghost btn-xs"
												onClick={() => setSelectedOrder(order)}>
												<Eye className="w-3.5 h-3.5" />
											</button>
										</td>
									</tr>
								))
							) : (
								<tr>
									<td colSpan="8" className="text-center py-20 opacity-50">
										No history found
									</td>
								</tr>
							)}
						</tbody>
					</table>
					{hasMore && (
						<div className="p-3 text-center border-t border-base-200">
							<button type="button" className="btn btn-sm btn-ghost" onClick={loadMore} disabled={isRefreshing}>
								Load {PAGE_SIZE} more
							</button>
						</div>
					)}
				</div>
			</div>

			{/* Detailed View Modal */}
			{selectedOrder && (
				<div className="modal modal-open">
					<div className="modal-box max-w-lg p-0 overflow-hidden max-h-[90vh] flex flex-col bg-base-100">
						{/* Static Header */}
						<div className="p-4 bg-base-200 border-b border-base-300 flex justify-between items-center shrink-0">
							<h3 className="font-bold">Order Details</h3>
							<button
								className="btn btn-sm btn-circle btn-ghost"
								onClick={() => setSelectedOrder(null)}>
								✕
							</button>
						</div>

						{/* Static Top Details: Order Number, Status, Customer Address */}
						<div className="p-6 pb-2 space-y-4 shrink-0">
							<div className="flex justify-between items-start">
								<div>
									<div className="text-xs font-bold opacity-40 uppercase">
										Order Number
									</div>
									<div className="flex items-center gap-3">
										<div className="font-mono font-bold text-lg">
											#{selectedOrder.order_number}
										</div>
										<PrintKitchenTicketButton order={selectedOrder} size="xs" />
									</div>
								</div>
								<div className="text-right">
									<div className="text-xs font-bold opacity-40 uppercase">
										Status
									</div>
									<div
										className={`badge gap-1 font-bold ${
											selectedOrder.pos_order_status === "cancelled"
												? "badge-error"
												: selectedOrder.pos_order_status === "refunded"
												? "badge-warning"
												: "badge-success"
										}`}>
										{selectedOrder.pos_order_status === "cancelled" ? (
											<XCircle className="w-3 h-3" />
										) : selectedOrder.pos_order_status === "refunded" ? (
											<Clock className="w-3 h-3" />
										) : (
											<CheckCircle2 className="w-3 h-3" />
										)}
										{selectedOrder.pos_order_status.toUpperCase()}
									</div>
								</div>
							</div>

							{/* Customer Details Section */}
							{(selectedOrder.customer_phone ||
								selectedOrder.delivery_address ||
								selectedOrder.building_info ||
								selectedOrder.customers?.building_info) && (
								<div className="bg-base-200/50 p-4 rounded-xl space-y-3">
									<div className="grid grid-cols-2 gap-1">
										{selectedOrder.customer_phone && (
											<div>
												<div className="text-[10px] opacity-40 mb-0.5 flex items-center gap-1">
													<Phone className="w-2.5 h-2.5" /> Phone
												</div>
												<CopyableText
													text={selectedOrder.customer_phone}
													label="phone number">
													<span className="text-sm font-bold font-mono">
														{selectedOrder.customer_phone}
													</span>
												</CopyableText>
											</div>
										)}
										{(selectedOrder.delivery_address ||
											selectedOrder.building_info ||
											selectedOrder.customers?.building_info) && (
											<div className="col-span-2 border-base-300/50">
												<div className="text-[10px] opacity-40 mb-0.5 flex items-center gap-1">
													<MapPin className="w-2.5 h-2.5" /> Delivery Address
												</div>
												<div className="text-sm font-medium leading-relaxed flex flex-wrap items-center gap-2">
													{selectedOrder.delivery_address && (
														<CopyableText
															text={selectedOrder.delivery_address}
															label="delivery address">
															<span>{selectedOrder.delivery_address}</span>
														</CopyableText>
													)}
													{(selectedOrder.building_info ||
														selectedOrder.customers?.building_info) && (
														<CopyableText
															text={
																selectedOrder.building_info ||
																selectedOrder.customers?.building_info
															}
															label="building info">
															<span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-base-300/70 text-base-content/80 font-normal">
																<Building2 className="w-3 h-3 text-primary shrink-0" />
																{selectedOrder.building_info ||
																	selectedOrder.customers?.building_info}
															</span>
														</CopyableText>
													)}
												</div>
											</div>
										)}
									</div>
								</div>
							)}
						</div>

						{/* Scrollable Order Items Section */}
						<div className="px-6 py-2 overflow-y-auto flex-1 min-h-0 space-y-2.5 max-h-56 border-y border-base-200">
							<h4 className="text-xs font-bold opacity-40 uppercase sticky top-0 bg-base-100 py-1 z-10">
								Items
							</h4>
							{itemLines(selectedOrder).map((item) => (
								<div key={item.id} className="flex flex-col gap-1">
									<div className="flex justify-between text-sm">
										<span className="font-medium">
											{item.quantity}x {item.name_burmese}
										</span>
										<span className="font-mono">฿{item.total}</span>
									</div>
									{item.notes.length > 0 && (
										<div className="ml-4 text-[10px] opacity-60 italic">{item.notes.join(", ")}</div>
									)}
								</div>
							))}
						</div>

						{/* Static Bottom Section: Totals & Footer Info */}
						<div className="p-6 pt-3 space-y-4 shrink-0 bg-base-100">
							<div className="space-y-1.5">
								<div className="flex justify-between text-sm">
									<span className="opacity-60">Subtotal</span>
									<span className="font-mono text-sm">
										฿{selectedOrder.subtotal}
									</span>
								</div>
								<div className="flex justify-between text-sm">
									<span className="opacity-60">Discount</span>
									<span className="font-mono text-sm text-error">
										-฿{selectedOrder.discount_amount}
									</span>
								</div>
								{selectedOrder.delivery_fee > 0 && (
									<div className="flex justify-between text-sm">
										<span className="opacity-60">Delivery Fee</span>
										<span className="font-mono text-sm text-accent">
											+฿{selectedOrder.delivery_fee}
										</span>
									</div>
								)}
								<div className="flex justify-between font-bold text-lg pt-2 border-t border-base-200">
									<span>Total</span>
									<span className="text-primary text-xl">
										฿{selectedOrder.total_amount}
									</span>
								</div>
							</div>

							<div className="bg-base-200 p-3 rounded-lg grid grid-cols-2 gap-4">
								<div>
									<div className="text-[10px] font-bold opacity-40 uppercase mb-1">
										Payment Method
									</div>
									<div className="text-sm font-bold flex items-center gap-2">
										<CheckCircle2 className="w-4 h-4 text-success" />
										{selectedOrder.payment_method?.toUpperCase()}
									</div>
								</div>
								<div>
									<div className="text-[10px] font-bold opacity-40 uppercase mb-1">
										Order Time
									</div>
									<div className="text-sm font-bold flex items-center gap-2">
										<Clock className="w-4 h-4 opacity-40" />
										{new Date(selectedOrder.created_at).toLocaleString()}
									</div>
								</div>
							</div>
						</div>
						<div className="p-4 bg-base-200 border-t border-base-300 flex justify-end shrink-0">
							<button
								className="btn btn-sm"
								onClick={() => setSelectedOrder(null)}>
								Close
							</button>
						</div>
					</div>
					<div
						className="modal-backdrop bg-black/50"
						onClick={() => setSelectedOrder(null)}></div>
				</div>
			)}
		</div>
	);
};

export default OrderHistoryTab;
