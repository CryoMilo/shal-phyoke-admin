// src/utils/toastUtils.jsx
import { toast } from "react-toastify";

// Small coloured dot with a mark, as in the agreed toast style.
const dot = (tone, mark) => (
	<span
		aria-hidden
		className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
		style={{ background: `var(--color-${tone})`, color: `var(--color-${tone}-content)` }}>
		{mark}
	</span>
);

export const showToast = {
	success: (message, options = {}) => toast.success(message, { icon: dot("success", "✓"), ...options }),
	error: (message, options = {}) => toast.error(message, { icon: dot("error", "!"), ...options }),
	info: (message, options = {}) => toast.info(message, { icon: dot("info", "i"), ...options }),
	warning: (message, options = {}) => toast.warning(message, { icon: dot("warning", "!"), ...options }),
};
