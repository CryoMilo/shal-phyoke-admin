// src/components/common/ToastContainer.jsx
import { ToastContainer as ToastifyContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { useMediaQuery, WIDE } from "../../hooks/useMediaQuery";

// Short dark toasts: top-centre on phones (clear of sheets and the bottom bar), top-right on wide screens.
export const ToastContainer = () => (
	<ToastifyContainer
		position={useMediaQuery(WIDE) ? "top-right" : "top-center"}
		autoClose={3000}
		hideProgressBar
		newestOnTop
		closeOnClick
		closeButton={false}
		pauseOnFocusLoss={false}
		draggable
		pauseOnHover
		theme="dark"
	/>
);
