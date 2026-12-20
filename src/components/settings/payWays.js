import { format } from "date-fns";

// The three payment methods and the ways each can be paid (Damian, 2026-12-20). The first way is listed first.
export const METHODS = {
	promptpay: { label: "PromptPay", kinds: ["qr", "account", "phone"] },
	truemoney: { label: "TrueMoney", kinds: ["qr", "phone"] },
	kpay: { label: "KPay", kinds: ["account", "qr"] },
};
export const wayLabel = (method, kind) => ({ qr: "QR", account: method === "kpay" ? "Account number" : "Bank account", phone: "Phone number" })[kind];
export const waySub = (w) => (w.kind === "qr" ? `Uploaded ${format(new Date(w.updated_at), "d MMM")}` : [w.bank, w.name, w.number].filter(Boolean).join(" · "));
