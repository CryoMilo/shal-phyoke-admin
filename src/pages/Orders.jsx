// pages/Orders.jsx
import { useState } from "react";
import NewOrderTab from "../components/orders/NewOrderTab";
import ActiveOrdersTab from "../components/orders/ActiveOrdersTab";
import { useQueryClient } from "@tanstack/react-query";
import { updateBuildingInfo } from "../api/customers";
import { usePayOrder, orderKeys } from "../queries/orders";
import OrderHistoryTab from "../components/orders/OrderHistoryTab";
import { showToast } from "../utils/toastUtils";
import useOrderStore from "../stores/orderStore";

import { Volume2 } from "lucide-react";
import SoundAlertsSheet from "../components/orders/SoundAlertsSheet";
import { TopBarAction } from "../components/shell/TopBarAction";
import { CashButton } from "../components/cash/CashCount";
import POSCrashBoundary from "../components/common/POSCrashBoundary";
import { Segmented } from "../components/ui/Segmented";

const TABS = [
	{ value: "new-order", label: "New" },
	{ value: "active-orders", label: "Active" },
	{ value: "order-history", label: "History" },
];

export const Orders = () => {
	const {
		cart,
		orderType,
		customerInfo,
		paymentMethod,
		editingOrderId,
		editingDraftId,
		deleteDraft,
		clearCart,
		submitOrder,
	} = useOrderStore();
	const payOrder = usePayOrder();
	const queryClient = useQueryClient();

	const [activeTab, setActiveTab] = useState("new-order");
	const [isProcessing, setIsProcessing] = useState(false);
	const [isSoundModalOpen, setIsSoundModalOpen] = useState(false);

	// The server prices the order, numbers it and prints the kitchen ticket (create_order).
	const processOrder = async () => {
		if (cart.length === 0 || isProcessing) return;

		setIsProcessing(true);
		try {
			const { data: order, error } = await submitOrder();
			if (error) throw error;
			// update_order_lines leaves payment alone; a payment picked while editing goes through pay_order.
			if (editingOrderId && (paymentMethod === "cash" || paymentMethod === "qr") && order.payment_status !== "paid") {
				await payOrder.mutateAsync({ id: order.id, method: paymentMethod });
			}

			// If building info was specified or modified, persist to customers table
			const targetCustomerId = customerInfo.customerId || order?.customer_id;
			if (orderType === "delivery" && targetCustomerId && customerInfo.buildingInfo !== undefined) {
				try {
					await updateBuildingInfo(targetCustomerId, customerInfo.buildingInfo?.trim() || null);
				} catch (custErr) {
					console.error("Failed to update customer building_info:", custErr);
				}
			}

			if (editingDraftId) {
				deleteDraft(editingDraftId);
			}

			showToast.success("Order processed successfully!");
			clearCart();
			// This phone sees its own order at once, without waiting for the broadcast.
			queryClient.invalidateQueries({ queryKey: orderKeys.all });
			queryClient.invalidateQueries({ queryKey: orderKeys.kitchenLoad });
			setActiveTab("active-orders");
		} catch (error) {
			// The cart and its client_request_id are kept, so pressing again can't make a second order.
			console.error("Error processing order:", error);
			showToast.error("Failed to process order: " + error.message);
		} finally {
			setIsProcessing(false);
		}
	};

	return (
		<div>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
				<Segmented className="w-full max-w-sm" options={TABS} value={activeTab} onChange={setActiveTab} />
				<TopBarAction>
					<CashButton />
				</TopBarAction>
				{activeTab === "active-orders" && (
					<TopBarAction>
						<button
							type="button"
							aria-label="Sound alerts"
							onClick={() => setIsSoundModalOpen(true)}
							className="press flex size-12 flex-none items-center justify-center rounded-field">
							<Volume2 className="size-5" aria-hidden />
						</button>
					</TopBarAction>
				)}
			</div>

			{/* Tab Content */}
			<>
				{activeTab === "new-order" ? (
					<POSCrashBoundary title="New Order Screen Issue" allowResetCart>
						<NewOrderTab
							processOrder={processOrder}
							isProcessing={isProcessing}
						/>
					</POSCrashBoundary>
				) : activeTab === "active-orders" ? (
					<POSCrashBoundary title="Active Orders Screen Issue">
						<ActiveOrdersTab />
					</POSCrashBoundary>
				) : (
					<POSCrashBoundary title="Order History Screen Issue">
						<OrderHistoryTab />
					</POSCrashBoundary>
				)}
			</>

			<SoundAlertsSheet
				isOpen={isSoundModalOpen}
				onClose={() => setIsSoundModalOpen(false)}
			/>
		</div>
	);
};

export default Orders;
