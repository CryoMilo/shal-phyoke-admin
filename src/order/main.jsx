import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
// First: order.css adjusts a few of the status cards for the app.
import "../track/status.css";
import "./order.css";

// /o/<token>: the link Pillow sent in Messenger. The token is the only thing the page knows.
const token = (window.location.pathname.split("/o/")[1] || "").replace(/\/$/, "");

createRoot(document.getElementById("root")).render(
	<StrictMode>
		<App token={token} />
	</StrictMode>,
);
