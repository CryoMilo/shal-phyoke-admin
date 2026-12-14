import { showToast } from "../../utils/toastUtils";

export const copyAccount = (employee) =>
	navigator.clipboard?.writeText(String(employee.bank_account ?? "")).then(
		() => showToast.success(`Copied ${employee.bank_name} account`),
		() => showToast.error("Couldn't copy")
	);

export const STATUS = { draft: ["neutral", "Draft"], generated: ["warning", "Generated"], paid: ["success", "Paid"] };
export const statusOf = (row) => row.payslip?.status ?? "draft";
