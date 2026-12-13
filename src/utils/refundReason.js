// Staff refunding a paid order say why and photograph the money handed back; the Cash page lists both.
export const needsRefundReason = (order, isAdmin) => order.payment_status === "paid" && !isAdmin;

export const EMPTY_REFUND = { reason: "", photo: null };
export const refundReady = (r) => Boolean(r.reason.trim() && r.photo);

// What to send to cancel_order: a reason and a photo only when they are needed.
export const cancelArgs = (id, needed, refund) => (needed ? { id, reason: refund.reason.trim(), photo: refund.photo } : { id });
