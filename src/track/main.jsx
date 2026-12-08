import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import TrackPage from "./TrackPage";
import "./track.css";

// /track/<token>: the token is the only thing the page knows.
const token = decodeURIComponent(window.location.pathname.split("/track/")[1] || "").replace(/\/$/, "");

createRoot(document.getElementById("root")).render(
	<StrictMode>
		<TrackPage token={token} />
	</StrictMode>,
);
