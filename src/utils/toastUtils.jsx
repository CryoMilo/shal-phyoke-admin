// src/utils/toastUtils.jsx
import { toast } from "react-toastify";

// Small coloured dot with a mark, as in the agreed toast style.
const dot = (bg, mark) => (
	<span
		aria-hidden
		className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
		style={{ background: bg }}>
		{mark}
	</span>
);

export const showToast = {
	success: (message, options = {}) => toast.success(message, { icon: dot("#30d158", "✓"), ...options }),
	error: (message, options = {}) => toast.error(message, { icon: dot("#ff453a", "!"), ...options }),
	info: (message, options = {}) => toast.info(message, { icon: dot("#0a84ff", "i"), ...options }),
	warning: (message, options = {}) => toast.warning(message, { icon: dot("#ff9f0a", "!"), ...options }),
};
