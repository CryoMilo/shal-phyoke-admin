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
import SoundAlertsModal from "../components/orders/SoundAlertsModal";
import POSCrashBoundary from "../components/common/POSCrashBoundary";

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
		<div className="p-4 bg-base-100 min-h-screen">
			{/* Tabs Navigation & Action Row */}
			<div className="flex flex-wrap items-center justify-between gap-3 mb-3">
				<div className="tabs tabs-boxed bg-base-200 p-1 w-fit rounded-lg flex items-center gap-1">
					<button
						className={`tab tab-lg ${
							activeTab === "new-order" ? "tab-active font-bold" : ""
						}`}
						onClick={() => setActiveTab("new-order")}>
						New
					</button>
					<button
						className={`tab tab-lg ${
							activeTab === "active-orders" ? "tab-active font-bold" : ""
						}`}
						onClick={() => setActiveTab("active-orders")}>
						Active
					</button>
					<button
						className={`tab tab-lg ${
							activeTab === "order-history" ? "tab-active font-bold" : ""
						}`}
						onClick={() => setActiveTab("order-history")}>
						History
					</button>
				</div>

				{/* Sound Alerts Trigger Button (Right corner on same row as tabs for Active Orders) */}
				{activeTab === "active-orders" && (
					<button
						onClick={() => setIsSoundModalOpen(true)}
						className="btn btn-sm md:btn-md btn-outline btn-primary gap-2 shadow-xs font-bold transition-all hover:scale-[1.02]"
						title="Sound Announcements">
						<Volume2 className="w-4 h-4 md:w-5 md:h-5 text-primary" />
						<span>Sound Alerts</span>
					</button>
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
						<ActiveOrdersTab onOpenSoundAlerts={() => setIsSoundModalOpen(true)} />
					</POSCrashBoundary>
				) : (
					<POSCrashBoundary title="Order History Screen Issue">
						<OrderHistoryTab />
					</POSCrashBoundary>
				)}
			</>

			{/* Sound Alerts Modal */}
			<SoundAlertsModal
				isOpen={isSoundModalOpen}
				onClose={() => setIsSoundModalOpen(false)}
			/>
		</div>
	);
};

export default Orders;
