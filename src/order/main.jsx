import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./order.css";

// /o/<token>: the link Pillow sent in Messenger. The token is the only thing the page knows.
const token = (window.location.pathname.split("/o/")[1] || "").replace(/\/$/, "");

createRoot(document.getElementById("root")).render(
	<StrictMode>
		<App token={token} />
	</StrictMode>,
);
