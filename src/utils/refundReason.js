// Staff refunding a paid order say why; the Cash page lists every refund with its reason.
export const needsRefundReason = (order, isAdmin) => order.payment_status === "paid" && !isAdmin;

// What to send to cancel_order: a reason only when one is needed.
export const cancelArgs = (id, needed, reason) => (needed ? { id, reason: reason.trim() } : { id });
