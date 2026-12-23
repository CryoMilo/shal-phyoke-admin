// components/ActiveOrdersTab.jsx
import React, { useState, useMemo } from "react";
import {
	Users,
	CheckCircle2,
	CreditCard,
	Banknote,
	Phone,
	MapPin,
	Building2,
	Truck,
	RefreshCw,
	Bike,
	Zap,
	ClipboardList,
	Check,
	X,
	AlertTriangle,
} from "lucide-react";
import PrintKitchenTicketButton from "./PrintKitchenTicketButton";
import { PaidStamp } from "./PaidStamp";
import DeliveryTripSelectModal from "../delivery/DeliveryTripSelectModal";
import TodayTripsModal from "../delivery/TodayTripsModal";
import { showToast } from "../../utils/toastUtils";
import { useActiveOrders, usePayOrder, useCompleteOrder, useCancelOrder } from "../../queries/orders";
import { needsTrip } from "../../utils/orderMath";
import { itemLines } from "../../utils/orderLines";
import PaymentModal from "../common/PaymentModal";
import { useAuth } from "../../contexts/AuthContext";
import { RefundReason } from "./RefundReason";
import { EMPTY_REFUND, cancelArgs, needsRefundReason, refundReady } from "../../utils/refundReason";
import { useRecordStaffTrip, useRecordBolt } from "../../queries/trips";
import CopyableText from "../common/CopyableText";
import { Badge } from "../ui/Badge";
import { GeneralNotes } from "./GeneralNotes";
import { OrderSheet } from "./OrderSheet";
import { TakeawayModal } from "./TakeawayModal";
import ComboMembers from "./ComboMembers";
import { useHoldDrag } from "./combine/useHoldDrag";
import { CombineConfirmSheet, CombinePickerSheet } from "./combine/CombineSheets";
import { combineBlock } from "../../utils/combineRules";
import { StockCheckSection } from "../requests/StockCheckSection";



const LEGEND = [
	["Takeaway", "bg-secondary"],
	["Pickup", "bg-info"],
	["Delivery", "bg-accent"],
];
// A pickup card's second line: where it was ordered (app orders are created by Pillow or the Messenger bot), else its phone.
const APP_SOURCE = { Pillow: "Order App", "Messenger bot": "Messenger" };
const pickupFrom = (o) => APP_SOURCE[o.created_by_name] ?? o.customer_phone ?? null;

// Synchronous guard to prevent duplicate order completions across re-renders
const inProgressOrders = new Set();
const NO_ORDERS = [];

const ActiveOrdersTab = () => {
	const { isAdmin, role } = useAuth();
	const recordStaffTrip = useRecordStaffTrip();
	const recordBoltDelivery = useRecordBolt();

	// Kept fresh by the shop:orders broadcast; no per-message fetch here.
	const { data: activeOrders = NO_ORDERS, refetch } = useActiveOrders();
	const [selectedTableId, setSelectedTableId] = useState(null);
	const [isRefreshing, setIsRefreshing] = useState(false);

	// In-house delivery trip selection states
	const [isTripModalOpen, setIsTripModalOpen] = useState(false);
	const [isTodayTripsOpen, setIsTodayTripsOpen] = useState(false);
	const [tripSelectionConfig, setTripSelectionConfig] = useState(null); // { type: 'staff'|'bolt', employee, tripFee }
	const [selectedDeliveryOrderIds, setSelectedDeliveryOrderIds] = useState([]);
	// Combining (admins only): hold a takeaway/delivery card and drop it on another, or More → Combine with… (picking).
	const [combinePair, setCombinePair] = useState(null); // { source, target }
	const [picking, setPicking] = useState(null);
	const [isSubmittingTrip, setIsSubmittingTrip] = useState(false);

	const fetchActiveOrders = async (isManual = false) => {
		if (isManual) setIsRefreshing(true);
		await refetch();
		if (isManual) setIsRefreshing(false);
	};

	const { tableGroups, singularOrders } = useMemo(() => {
		const hubs = {};
		const singulars = [];

		activeOrders.forEach((order) => {
			if (order.order_type === "dine_in") {
				const key = order.table_number || "?";
				if (!hubs[key]) {
					hubs[key] = {
						id: key,
						isDineIn: true,
						orders: [],
						total: 0,
						unpaidCount: 0,
						oldestOrder: order.created_at,
					};
				}
				hubs[key].orders.push(order);
				// Hub total should exclude delivery fees for business accounting consistency
				hubs[key].total +=
					Number(order.total_amount) - Number(order.delivery_fee || 0);
				if (order.payment_status === "unpaid") hubs[key].unpaidCount++;
				if (new Date(order.created_at) < new Date(hubs[key].oldestOrder)) {
					hubs[key].oldestOrder = order.created_at;
				}
			} else {
				// Takeaway, Pickup and Delivery are singular
				singulars.push(order);
			}
		});

		const sortedHubs = Object.values(hubs).sort(
			(a, b) => Number(a.id) - Number(b.id)
		);
		const sortedSingulars = singulars.sort(
			(a, b) => new Date(a.created_at) - new Date(b.created_at)
		);

		return { tableGroups: sortedHubs, singularOrders: sortedSingulars };
	}, [activeOrders]);

	const currentTableData = useMemo(() => {
		// This now only needs to handle Dine-in Hubs for the modal
		return tableGroups.find((g) => g.id === selectedTableId);
	}, [tableGroups, selectedTableId]);

	const { bind, holding, drag } = useHoldDrag({
		enabled: isAdmin && !tripSelectionConfig && !selectedTableId && !combinePair && !picking,
		onDrop: (sourceId, targetId) => {
			const source = singularOrders.find((o) => o.id === sourceId);
			const target = singularOrders.find((o) => o.id === targetId);
			if (source && target && !combineBlock(source, target)) setCombinePair({ source, target });
		},
	});
	const dragSource = drag && singularOrders.find((o) => o.id === drag.id);

	const getTimeElapsed = (startTime) => {
		const diff = Math.floor((new Date() - new Date(startTime)) / 60000);
		return `${diff}m`;
	};

	const pendingDeliveryOrdersCount = useMemo(() => {
		return singularOrders.filter(
			(o) => needsTrip(o)
		).length;
	}, [singularOrders]);

	const handleConfirmTripSelection = async () => {
		if (!tripSelectionConfig || selectedDeliveryOrderIds.length === 0) return;
		setIsSubmittingTrip(true);
		try {
			if (tripSelectionConfig.type === "staff") {
				await recordStaffTrip.mutateAsync({
					employeeId: tripSelectionConfig.employee.id,
					orderIds: selectedDeliveryOrderIds,
					tripFee: tripSelectionConfig.tripFee,
				});
				setTripSelectionConfig(null);
				setSelectedDeliveryOrderIds([]);
			} else if (tripSelectionConfig.type === "bolt") {
				await recordBoltDelivery.mutateAsync({
					orderIds: selectedDeliveryOrderIds,
				});
				setTripSelectionConfig(null);
				setSelectedDeliveryOrderIds([]);
			}
		} catch {
			// the shared mutation error toast already told the user
		} finally {
			setIsSubmittingTrip(false);
		}
	};

	return (
		<div className="space-y-8 pb-20">
			{/* Staff only: counts Pillow needs for an app order, above everything else (approved mockup S1). */}
			{role === "staff" && <StockCheckSection />}
			{/* SECTION 1: SINGULAR ORDERS (Takeaway, Pickup & Delivery) */}
			<section>
				<div className="flex flex-wrap justify-between items-center gap-2 mb-4">
					<div className="flex items-center gap-2">
						<h2 className="text-xl font-black uppercase tracking-tight text-secondary">
							Takeaway, Pickup & Delivery
						</h2>
						<span className="badge badge-secondary badge-sm font-bold">
							{singularOrders.length}
						</span>
					</div>

					<div className="flex items-center gap-2">
						{!tripSelectionConfig && (
							<>
								{isAdmin && (
									<button
										type="button"
										onClick={() => setIsTripModalOpen(true)}
										className="btn btn-primary btn-xs sm:btn-sm gap-1.5 font-bold shadow-sm">
										<Bike className="w-3.5 h-3.5" />
										<span>Record Trip</span>
										{pendingDeliveryOrdersCount > 0 && (
											<span className="badge badge-warning badge-xs font-bold">
												{pendingDeliveryOrdersCount}
											</span>
										)}
									</button>
								)}
								<button
									type="button"
									onClick={() => setIsTodayTripsOpen(true)}
									className="btn btn-outline btn-xs sm:btn-sm gap-1 opacity-80 hover:opacity-100">
									<ClipboardList className="w-3.5 h-3.5" />
									<span className="hidden sm:inline">Today's Trips</span>
								</button>
							</>
						)}
						<button
							onClick={() => fetchActiveOrders(true)}
							disabled={isRefreshing}
							className="btn btn-ghost btn-xs gap-1 opacity-70 hover:opacity-100"
							title="Sync active orders with server">
							<RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-primary" : ""}`} />
							<span className="text-xs hidden sm:inline">Refresh</span>
						</button>
					</div>
				</div>
				{/* The colour key, so the cards don't rest on colour alone (approved Pickup mockup). */}
				<div className="-mt-2 mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-base-content/70">
					{LEGEND.map(([label, dot]) => (
						<span key={label} className="inline-flex items-center gap-1.5">
							<span className={`size-2.5 rounded-full ${dot}`} aria-hidden />
							{label}
						</span>
					))}
				</div>

				{/* Trip Selection Mode Banner */}
				{tripSelectionConfig && (
					<div className="bg-primary/10 border-2 border-primary/50 rounded-2xl p-4 mb-4 flex flex-wrap items-center justify-between gap-3 shadow-md animate-in fade-in slide-in-from-top-2">
						<div className="flex items-center gap-3">
							<div
								className={`w-10 h-10 rounded-xl flex items-center justify-center font-black ${
									tripSelectionConfig.type === "bolt"
										? "bg-amber-500 text-black"
										: "bg-primary text-primary-content"
								}`}>
								{tripSelectionConfig.type === "bolt" ? (
									<Zap className="w-5 h-5 fill-current" />
								) : (
									<Bike className="w-5 h-5" />
								)}
							</div>
							<div>
								<h4 className="font-bold text-sm text-base-content">
									{tripSelectionConfig.type === "bolt"
										? "Selecting Orders for Bolt Delivery"
										: `Assigning Trip to ${tripSelectionConfig.employee?.name}`}
								</h4>
								<p className="text-xs text-base-content/70">
									<span className="font-bold text-primary">
										{selectedDeliveryOrderIds.length}
									</span>{" "}
									delivery order(s) selected
									{tripSelectionConfig.type === "staff" && (
										<span> • Fixed Payout: ฿{tripSelectionConfig.tripFee}</span>
									)}
								</p>
							</div>
						</div>
						<div className="flex items-center gap-2">
							<button
								type="button"
								onClick={() => {
									setTripSelectionConfig(null);
									setSelectedDeliveryOrderIds([]);
								}}
								disabled={isSubmittingTrip}
								className="btn btn-sm btn-ghost">
								Cancel
							</button>
							<button
								type="button"
								onClick={handleConfirmTripSelection}
								disabled={selectedDeliveryOrderIds.length === 0 || isSubmittingTrip}
								className="btn btn-sm btn-primary font-bold gap-1.5 shadow-md">
								{isSubmittingTrip ? (
									<span className="loading loading-spinner loading-xs"></span>
								) : (
									<CheckCircle2 className="w-4 h-4" />
								)}
								Done ({selectedDeliveryOrderIds.length})
							</button>
						</div>
					</div>
				)}

				{singularOrders.length > 0 ? (
					<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
						{singularOrders.map((order) => {
							const isSelectionMode = !!tripSelectionConfig;
							const isEligibleDelivery =
								needsTrip(order);
							const isSelected = selectedDeliveryOrderIds.includes(order.id);
							const lifted = drag?.id === order.id;
							const why = dragSource && !lifted ? combineBlock(dragSource, order) : null;
							const over = dragSource && !lifted && !why && drag.overId === order.id;

							const handleCardClick = () => {
								if (isSelectionMode) {
									if (!isEligibleDelivery) return;
									setSelectedDeliveryOrderIds((prev) =>
										prev.includes(order.id)
											? prev.filter((id) => id !== order.id)
											: [...prev, order.id]
									);
								} else {
									setSelectedTableId(`singular-${order.id}`);
								}
							};

							return (
								<div
									key={order.id}
									{...bind(order.id)}
									style={lifted ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(-2deg) scale(1.05)` } : undefined}
									className={`press relative cursor-pointer rounded-box border-2 bg-base-100 shadow-card ${
										lifted ? "z-40 border-primary shadow-overlay" : "transition-[background-color,border-color,opacity,transform] duration-150"
									}
										${
											lifted
												? ""
												: dragSource
												? why
													? "border-base-300"
													: over
														? "scale-[1.03] border-primary bg-primary/15 ring-4 ring-primary/25"
														: "border-dashed border-primary bg-primary/5"
												: isSelectionMode
												? isEligibleDelivery
													? isSelected
														? "border-primary ring-2 ring-primary"
														: "border-primary/30 hover:border-primary"
													: "pointer-events-none cursor-not-allowed border-base-300 opacity-30 grayscale"
												: "border-primary/30 hover:border-primary"
										}`}
									onClick={handleCardClick}>
									{why && (
										<span className="absolute inset-x-2 bottom-2 z-10 rounded-lg bg-error/15 px-1 py-0.5 text-center text-xs font-semibold text-error-content">
											{why}
										</span>
									)}
									<div className={`card-body p-3 items-center text-center ${why ? "opacity-35 grayscale" : ""}`}>
										{/* Selection Checkbox */}
										{isSelectionMode && isEligibleDelivery && (
											<div className="absolute top-2 left-2">
												<div
													className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
														isSelected
															? "bg-primary text-primary-content border-primary"
															: "bg-base-100 border-base-300"
													}`}>
													{isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
												</div>
											</div>
										)}

										<div className="absolute top-2 right-2">
											<div className="text-[10px] opacity-40 font-mono">
												{getTimeElapsed(order.created_at)}
											</div>
										</div>

										<div
											className={`w-12 h-12 rounded-full flex items-center justify-center font-black text-xl mb-1
											${
												order.order_type === "delivery"
													? "bg-accent text-accent-content"
													: order.order_type === "pickup"
														? "bg-info text-info-content"
														: "bg-secondary text-secondary-content"
											}`}>
											{order.table_number ||
												order.customer_name?.substring(0, 2).toUpperCase() ||
												"?"}
										</div>

										<div className="text-xs font-bold truncate w-full px-1">
											{order.customer_name ||
												(order.order_type === "takeaway" && order.table_number
													? `Table ${order.table_number}`
													: order.order_type.toUpperCase())}
										</div>

										{order.order_type === "pickup" && pickupFrom(order) && (
											<div className="text-[10px] opacity-60 truncate w-full px-1">{pickupFrom(order)}</div>
										)}

										{order.order_type === "delivery" && (
											<div className="flex flex-col items-center mt-1 w-full px-1 overflow-hidden">
												{order.delivery_address && (
													<div className="text-[10px] opacity-60 truncate w-full">
														{order.delivery_address}
													</div>
												)}
												{(order.building_info || order.customers?.building_info) && (
													<div className="text-[9px] text-primary font-medium truncate w-full flex items-center justify-center gap-0.5">
														<Building2 className="w-2.5 h-2.5 shrink-0" />
														<span className="truncate">
															{order.building_info || order.customers?.building_info}
														</span>
													</div>
												)}
											</div>
										)}

										<div className="flex flex-wrap gap-1 mt-1 justify-center">
											<Badge tone={order.payment_status === "paid" ? "success" : "warning"}>
												{order.payment_status === "paid" ? "Paid" : "Unpaid"}
											</Badge>
											{order.pos_order_status === "ready" && <Badge tone="success">Ready</Badge>}
											{order.pos_order_status === "out_for_delivery" && !order.delivered_at && <Badge tone="success">On the way</Badge>}

											{order.order_type === "delivery" && (
												<Badge tone={needsTrip(order) ? "warning" : "neutral"} className="gap-1">
													{!needsTrip(order) && order.delivery_provider === "bolt" ? (
														<Zap className="size-3" aria-hidden />
													) : (
														<Bike className="size-3" aria-hidden />
													)}
													{!needsTrip(order)
														? order.delivery_provider === "bolt"
															? "Bolt"
															: "Trip done"
														: "Trip needed"}
												</Badge>
											)}
										</div>
										{order.delivered_by_name && (
											<div className="mt-1 w-full truncate px-1 text-[10px] font-medium text-success">Delivered by {order.delivered_by_name}</div>
										)}
									</div>
								</div>
							);
						})}
					</div>
				) : (
					<div className="py-8 text-center bg-base-200/50 rounded-2xl border-2 border-dashed border-base-300">
						<p className="text-sm opacity-40 font-medium">No active buzzers</p>
					</div>
				)}
			</section>

			<div className="divider opacity-50"></div>

			{/* SECTION 2: DINE-IN HUBS */}
			<section>
				<div className="flex justify-between items-center mb-4">
					<div className="flex items-center gap-2">
						<h2 className="text-xl font-black uppercase tracking-tight text-primary">
							Table Hubs
						</h2>
						<span className="badge badge-primary badge-sm font-bold">
							{tableGroups.length}
						</span>
					</div>
				</div>

				<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
					{tableGroups.map((group) => (
						<div
							key={group.id}
							className="press cursor-pointer rounded-box border-2 border-primary/30 bg-base-100 shadow-card transition-colors hover:border-primary"
							onClick={() => setSelectedTableId(group.id)}>
							<div className="card-body p-3">
								<div className="flex justify-between items-start">
									<div className="w-10 h-10 rounded-lg bg-primary text-primary-content flex items-center justify-center font-black text-xl">
										{group.id}
									</div>
									<div className="text-right">
										<div className="text-[10px] opacity-40 font-mono">
											{getTimeElapsed(group.oldestOrder)}
										</div>
										{group.unpaidCount > 0 && (
											<Badge tone="warning">Unpaid</Badge>
										)}
									</div>
								</div>

								<div className="mt-2 flex justify-between items-end">
									<div className="flex flex-col">
										<span className="text-[10px] opacity-50 font-bold uppercase">
											Bills
										</span>
										<span className="font-bold text-sm leading-none">
											{group.orders.length}
										</span>
									</div>
									<div className="text-right">
										<span className="text-[10px] opacity-50 font-bold uppercase block">
											Total
										</span>
										<span className="font-bold text-primary text-sm leading-none">
											฿{group.total.toFixed(0)}
										</span>
									</div>
								</div>
							</div>
						</div>
					))}

					{tableGroups.length === 0 && (
						<div className="col-span-full py-8 text-center bg-base-200/50 rounded-2xl border-2 border-dashed border-base-300">
							<p className="text-sm opacity-40 font-medium">No active tables</p>
						</div>
					)}
				</div>
			</section>

			{/* MODAL HANDLING */}
			{selectedTableId &&
				(String(selectedTableId).startsWith("singular-") ? (
					<SingularOrderModal
						order={singularOrders.find(
							(o) => o.id === String(selectedTableId).replace("singular-", "")
						)}
						onClose={() => setSelectedTableId(null)}
						onUpdate={fetchActiveOrders}
						onCombine={
							isAdmin
								? (order) => {
										setSelectedTableId(null);
										setPicking(order);
									}
								: undefined
						}
					/>
				) : currentTableData ? (
					<TableBillsModal
						table={currentTableData}
						onClose={() => setSelectedTableId(null)}
						onUpdate={fetchActiveOrders}
					/>
				) : null)}

			{isAdmin && (
				<DeliveryTripSelectModal
					isOpen={isTripModalOpen}
					onClose={() => setIsTripModalOpen(false)}
					onStartSelection={(config) => {
						setTripSelectionConfig(config);
						setSelectedDeliveryOrderIds([]);
					}}
				/>
			)}

			<TodayTripsModal
				isOpen={isTodayTripsOpen}
				onClose={() => setIsTodayTripsOpen(false)}
			/>

			{/* Combining: the ring that fills during the hold, the hint while a card is lifted, then the sheets. */}
			{holding && (
				<svg aria-hidden className="pointer-events-none fixed z-50 size-16 -translate-x-1/2 -translate-y-1/2" style={{ left: holding.x, top: holding.y }} viewBox="0 0 64 64">
					<circle cx="32" cy="32" r="26" fill="none" strokeWidth="4" className="hold-ring stroke-primary" />
				</svg>
			)}
			{dragSource && (
				<div className="pointer-events-none fixed inset-x-4 bottom-[calc(20px+env(safe-area-inset-bottom))] z-50 flex items-center justify-between gap-3 rounded-2xl bg-[var(--toastify-color-dark)] px-4 py-3 text-[15px] text-[var(--toastify-text-color-dark)] shadow-overlay">
					<span className="font-semibold">Drop on an order to combine</span>
					<span className="text-[13px] opacity-75">Let go here to cancel</span>
				</div>
			)}
			{picking && (
				<CombinePickerSheet
					source={picking}
					onClose={() => setPicking(null)}
					onPick={(target) => {
						setCombinePair({ source: picking, target });
						setPicking(null);
					}}
				/>
			)}
			{combinePair && <CombineConfirmSheet source={combinePair.source} target={combinePair.target} onClose={() => setCombinePair(null)} />}
		</div>
	);
};

// Takeaway: the old-style pop-up; delivery: the order sheet. Payment opens in place of either.
const SingularOrderModal = ({ order, onClose, onUpdate, onCombine }) => {
	const payOrder = usePayOrder();
	const [method, setMethod] = useState(null);
	const [paying, setPaying] = useState(false);
	if (!order) return null;

	const confirmPay = async () => {
		setPaying(true);
		try {
			await payOrder.mutateAsync({ id: order.id, method });
			showToast.success("Payment recorded");
			onUpdate();
			setMethod(null);
		} catch (error) {
			showToast.error("Payment failed: " + error.message);
		} finally {
			setPaying(false);
		}
	};

	if (method)
		return (
			<PaymentModal
				isOpen
				onClose={() => !paying && setMethod(null)}
				onConfirm={confirmPay}
				amount={order.total_amount}
				paymentMethod={method}
				loading={paying}
			/>
		);
	if (order.order_type === "takeaway") return <TakeawayModal order={order} onClose={onClose} onPay={setMethod} onCombine={onCombine} />;
	return (
		<OrderSheet
			order={order}
			onClose={onClose}
			onCombine={onCombine}
			onPay={(_, m) => setMethod(m)}
		/>
	);
};

const TableBillsModal = ({ table, onClose, onUpdate }) => {
	const [confirmAction, setConfirmAction] = useState(null);
	const [refund, setRefund] = useState(EMPTY_REFUND);
	const { isAdmin } = useAuth();
	const [processingOrders, setProcessingOrders] = useState(new Set());
	const [isPaymentProcessing, setIsPaymentProcessing] = useState(false);

	// Payment Confirmation Modal State
	const [showPaymentModal, setShowPaymentModal] = useState(false);
	const [pendingPaymentData, setPendingPaymentData] = useState(null);
	const payOrder = usePayOrder();
	const completeOrder = useCompleteOrder();
	const cancelOrder = useCancelOrder();
	const [choosingPayAll, setChoosingPayAll] = useState(false);
	const unpaid = table.orders.filter((o) => o.payment_status === "unpaid");
	const unpaidTotal = unpaid.reduce((n, o) => n + Number(o.total_amount), 0);

	// Pay the whole table: the old payment pop-up for the sum, then each unpaid bill through pay_order.
	const startPayAll = (method) => {
		setChoosingPayAll(false);
		setPendingPaymentData({ all: true, amount: unpaidTotal, method });
		setShowPaymentModal(true);
	};
	const payAll = async (method) => {
		let paid = 0;
		try {
			for (const o of unpaid) {
				await payOrder.mutateAsync({ id: o.id, method });
				paid++;
			}
			showToast.success(`Table paid: ${paid} bill${paid === 1 ? "" : "s"}`);
		} catch (error) {
			console.error("Pay table error:", error);
			showToast.error(`Paid ${paid} of ${unpaid.length} bills: ${error.message || "Unknown error"}`);
		} finally {
			onUpdate();
		}
	};

	const handleCompleteOrder = async (orderId) => {
		// Synchronous check using module-level Set (not affected by React render cycle)
		if (inProgressOrders.has(orderId)) return;
		inProgressOrders.add(orderId);

		// Also update UI state to show loading spinner
		setProcessingOrders((prev) => new Set(prev).add(orderId));

		try {
			// complete_order checks paid and the trip/Bolt rule; sales are read from the lines.
			await completeOrder.mutateAsync(orderId);

			showToast.success("Order completed and recorded successfully");
			onUpdate();
		} catch (error) {
			console.error("Error completing order:", error);
			showToast.error(
				"Failed to complete order: " + (error.message || "Unknown error")
			);
		} finally {
			// Remove from both guards
			inProgressOrders.delete(orderId);
			setProcessingOrders((prev) => {
				const newSet = new Set(prev);
				newSet.delete(orderId);
				return newSet;
			});
		}
	};

	const handlePaymentClick = (order, method) => {
		setPendingPaymentData({
			orderId: order.id,
			amount: order.total_amount,
			method: method,
			updates: {
				payment_status: "paid",
				payment_method: method,
			},
		});
		setShowPaymentModal(true);
	};

	const handlePaymentConfirm = async () => {
		if (!pendingPaymentData || isPaymentProcessing) return;

		setIsPaymentProcessing(true);
		try {
			const { orderId, updates, all, method } = pendingPaymentData;
			if (all) await payAll(method);
			else await handleAction(orderId, updates);
			setShowPaymentModal(false);
			setPendingPaymentData(null);
		} catch (error) {
			console.error("Payment confirmation error:", error);
		} finally {
			setIsPaymentProcessing(false);
		}
	};

	const handleAction = async (orderId, updates) => {
		try {
			if (updates.payment_status === "paid") {
				await payOrder.mutateAsync({ id: orderId, method: updates.payment_method });
				showToast.success("Payment recorded successfully");
			} else if (updates.pos_order_status === "cancelled" || updates.pos_order_status === "refunded") {
				// cancel_order turns a paid order's payment into refunded.
				await cancelOrder.mutateAsync(cancelArgs(orderId, updates.needsReason, updates.refund ?? EMPTY_REFUND));
				showToast.success(`Order ${updates.pos_order_status === "cancelled" ? "cancelled" : "refunded"} successfully`);
			}
			onUpdate();
		} catch (error) {
			console.error("Error updating order:", error);
			showToast.error("Update failed: " + (error.message || "Unknown error"));
		}
	};

	return (
		<div className="modal modal-open">
			<div className="modal-box max-w-4xl p-0 overflow-hidden bg-base-200 rounded-box shadow-overlay">
				<div className="p-4 bg-base-100 border-b border-base-300 flex justify-between items-center">
					<div className="flex items-center gap-3">
						<div className="badge badge-primary badge-lg p-4 font-bold">
							{table.isDineIn
								? `Table ${table.id}`
								: table.id === "Delivery"
								? "Delivery Hub"
								: "Takeaway Hub"}
						</div>
						<div className="text-sm opacity-60 font-medium">
							{table.orders.length} Bills • Total ฿{table.total.toFixed(2)}
						</div>
					</div>
					<button className="btn btn-sm btn-circle btn-ghost" aria-label="Close" onClick={onClose}>
						<X className="size-4" aria-hidden />
					</button>
				</div>

				<div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto">
					{table.orders.map((order) => (
						<div
							key={order.id}
							className="card bg-base-100 border border-base-300 shadow-sm">
							<div className="card-body p-4">
								<div className="flex justify-between items-start">
									<div>
										<div className="flex items-center gap-2">
											<h4 className="font-bold text-sm font-mono">
												#{order.order_number || order.id.slice(0, 8)}
											</h4>
											<PrintKitchenTicketButton order={order} size="xs" />
										</div>
										{order.customer_name && (
											<p className="text-xs opacity-60 flex items-center gap-1">
												<Users className="w-3 h-3" /> {order.customer_name}
											</p>
										)}
									</div>
									<div className="flex flex-col items-end gap-1">
										<span
											className={`badge badge-sm font-bold ${
												order.payment_status === "paid"
													? "badge-success"
													: "badge-warning"
											}`}>
											{order.payment_status === "paid" ? "PAID" : "UNPAID"}
										</span>

									</div>
								</div>

								<div className="divider my-1"></div>

								<div className="space-y-2">
									{itemLines(order).map((item) => {
										return (
											<div key={item.id} className="flex flex-col text-xs">
												<div className="flex justify-between">
													<span className="font-medium">
														{item.quantity}x {item.name_burmese}
													</span>
													<span className="font-mono">฿{item.total}</span>
												</div>
												{item.notes.length > 0 && (
													<ul className="ml-4 mt-0.5 space-y-0.5 opacity-70 italic text-[10px]">
														{item.notes.map((note, nIdx) => (
															<li key={nIdx} className="flex items-start gap-1">
																<span className="mt-1 w-1 h-1 rounded-full bg-base-content shrink-0"></span>
																{note}
															</li>
														))}
													</ul>
												)}
												<ComboMembers members={item.members} className="mt-0.5" />
											</div>
										);
									})}
								</div>

								{order.notes?.trim() && (
									<div className="mt-3">
										<GeneralNotes notes={order.notes} />
									</div>
								)}
								<div className="flex justify-between items-center mt-3 pt-2 border-t border-base-200">
									<span className="font-bold">Total Bill</span>
									<span className="flex items-center gap-2">
										{order.payment_status === "paid" && <PaidStamp method={order.payment_method} size={48} />}
										<span className="font-bold text-primary">฿{order.total_amount}</span>
									</span>
								</div>

								<div className="card-actions grid grid-cols-2 gap-2 mt-4">
									{order.payment_status !== "paid" ? (
										<>
											<button
												className="btn btn-sm btn-success gap-2 rounded-field press font-medium"
												onClick={() => handlePaymentClick(order, "cash")}>
												<Banknote className="w-4 h-4" /> Cash
											</button>
											<button
												className="btn btn-sm btn-info gap-2 rounded-field press font-medium"
												onClick={() => handlePaymentClick(order, "qr")}>
												<CreditCard className="w-4 h-4" /> QR
											</button>
										</>
									) : (
										<>
											<button
												className="btn btn-sm btn-primary col-span-2 gap-2 rounded-field press font-medium"
												onClick={() => handleCompleteOrder(order.id)}
												disabled={
													processingOrders.has(order.id) ||
													needsTrip(order)
												}
												title={
													needsTrip(order)
														? "Assign to Staff Trip or Bolt before completing"
														: ""
												}>
												{processingOrders.has(order.id) ? (
													<span className="loading loading-spinner loading-xs"></span>
												) : (
													<CheckCircle2 className="w-4 h-4" />
												)}
												Complete & Close Bill
											</button>
											{needsTrip(order) && (
												<div className="col-span-2 text-center p-1.5 bg-warning/10 border border-warning/30 rounded-lg">
													<span className="text-[11px] font-bold text-warning flex items-center justify-center gap-1">
														<AlertTriangle className="size-3.5" aria-hidden /> Assign to Staff Trip or Bolt before completing
													</span>
												</div>
											)}
										</>
									)}

									{confirmAction?.orderId === order.id ? (
										<div className="col-span-2 mt-2 flex flex-wrap gap-2">
											{needsRefundReason(order, isAdmin) && <RefundReason value={refund} onChange={setRefund} />}
											<button
												className="btn btn-xs btn-error flex-1 rounded-field press font-medium"
												disabled={needsRefundReason(order, isAdmin) && !refundReady(refund)}
												onClick={() => {
													const isPaid = order.payment_status === "paid";
													handleAction(order.id, {
														pos_order_status: isPaid ? "refunded" : "cancelled",
														needsReason: needsRefundReason(order, isAdmin),
														refund,
													});
													setConfirmAction(null);
													setRefund(EMPTY_REFUND);
												}}>
												Confirm{" "}
												{order.payment_status === "paid" ? "Refund" : "Cancel"}
											</button>
											<button
												className="btn btn-xs flex-1 border-0 bg-base-300/70 hover:bg-base-300 rounded-field press font-medium"
												onClick={() => setConfirmAction(null)}>
												No, keep it
											</button>
										</div>
									) : (
										<button
											className="btn btn-xs btn-ghost text-error col-span-2 mt-2 opacity-50 hover:opacity-100 rounded-field press font-medium"
											onClick={() => {
												const isPaid = order.payment_status === "paid";
												setConfirmAction({
													orderId: order.id,
													type: isPaid ? "refund" : "cancel",
												});
											}}>
											{order.payment_status === "paid"
												? "Refund Bill"
												: "Cancel Bill"}
										</button>
									)}
								</div>
							</div>
						</div>
					))}
				</div>

				<div className="p-4 bg-base-100 border-t border-base-300 flex flex-wrap justify-end gap-2">
					{unpaid.length > 0 &&
						(choosingPayAll ? (
							<>
								<button className="btn btn-success gap-2 rounded-field press font-medium" onClick={() => startPayAll("cash")} aria-label="Pay table with Cash">
									<Banknote className="w-4 h-4" /> Cash
								</button>
								<button className="btn btn-info gap-2 rounded-field press font-medium" onClick={() => startPayAll("qr")} aria-label="Pay table with QR">
									<CreditCard className="w-4 h-4" /> QR
								</button>
								<button className="btn border-0 bg-base-300/70 hover:bg-base-300 rounded-field press font-medium" onClick={() => setChoosingPayAll(false)}>
									Back
								</button>
							</>
						) : (
							<button className="btn btn-primary gap-2 rounded-field press font-medium" onClick={() => setChoosingPayAll(true)}>
								<Banknote className="w-4 h-4" /> Pay table ฿{unpaidTotal.toFixed(0)}
							</button>
						))}
					<button className="btn border-0 bg-base-300/70 hover:bg-base-300 rounded-field press font-medium" onClick={onClose}>
						Close
					</button>
				</div>
			</div>

			<PaymentModal
				isOpen={showPaymentModal}
				onClose={() => !isPaymentProcessing && setShowPaymentModal(false)}
				onConfirm={handlePaymentConfirm}
				amount={pendingPaymentData?.amount || 0}
				paymentMethod={pendingPaymentData?.method}
				loading={isPaymentProcessing}
			/>

			<div
				className="modal-backdrop bg-black/50"
				onClick={() => !isPaymentProcessing && onClose()}></div>
		</div>
	);
};

export default ActiveOrdersTab;
