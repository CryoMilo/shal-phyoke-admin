// src/components/orders/PrintKitchenTicketButton.jsx
import React, { useState } from "react";
import { Printer } from "lucide-react";
import { showToast } from "../../utils/toastUtils";
import { useReprintTicket } from "../../queries/orders";

const PrintKitchenTicketButton = ({ order, size = "sm" }) => {
	const [status, setStatus] = useState("idle");
	const reprint = useReprintTicket();

	const handlePrint = async () => {
		setStatus("sending");

		// The server writes the print_jobs row (reprint_kitchen_ticket), the same ticket create_order prints.
		try {
			await reprint.mutateAsync(order.id);
			showToast.success("Ticket sent to kitchen printer");
			setStatus("sent");
		} catch {
			showToast.error("Failed to send to printer");
			setStatus("error");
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
