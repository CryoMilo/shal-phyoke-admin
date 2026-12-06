// src/components/orders/PrintKitchenTicketButton.jsx
import React, { useState } from "react";
import { Printer } from "lucide-react";
import { showToast } from "../../utils/toastUtils";
import useOrderStore from "../../stores/orderStore";

const PrintKitchenTicketButton = ({ order, size = "sm" }) => {
	const [status, setStatus] = useState("idle");
	const reprintTicket = useOrderStore((s) => s.reprintTicket);

	const handlePrint = async () => {
		setStatus("sending");

		// The server writes the print_jobs row (reprint_kitchen_ticket), the same ticket create_order prints.
		const { error } = await reprintTicket(order.id);

		if (error) {
			showToast.error("Failed to send to printer");
			setStatus("error");
		} else {
			showToast.success("Ticket sent to kitchen printer");
			setStatus("sent");
		}

		setTimeout(() => setStatus("idle"), 3000);
	};

	return (
		<button
			onClick={handlePrint}
			disabled={status === "sending"}
			className={`btn btn-${size} btn-outline gap-2 ${
				status === "sent"
					? "btn-success"
					: status === "error"
					? "btn-error"
					: ""
			}`}>
			{status === "sending" ? (
				<span className="loading loading-spinner loading-xs" />
			) : (
				<Printer className="w-4 h-4" />
			)}
			{status === "idle" && "Print"}
			{status === "sending" && "Sending..."}
			{status === "sent" && "Sent!"}
			{status === "error" && "Failed"}
		</button>
	);
};

export default PrintKitchenTicketButton;
