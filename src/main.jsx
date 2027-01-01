import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { router } from "./router";
import { AuthProvider } from "./contexts/AuthContext";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { queryClient, persistOptions } from "./queries/client";
import { ToastContainer } from "./components/common/ToastContainer";
import { ConfirmBox } from "./components/ui/ConfirmBox";
import "./index.css";

// Standalone Detection
if (window.navigator.standalone === true) {
	document.body.classList.add("standalone-mode");
	console.log("App is running in standalone mode");
}

// Touch Event Overrides to prevent double-tap zoom
let lastTouchEnd = 0;
document.addEventListener("touchend", (e) => {
	const now = Date.now();
	if (now - lastTouchEnd <= 300) {
		e.preventDefault();
	}
	lastTouchEnd = now;
}, { passive: false });

// Suppress long-press menus
document.addEventListener("contextmenu", (e) => {
	e.preventDefault();
}, false);

// Prevent text selection
document.addEventListener("selectstart", (e) => {
	e.preventDefault();
}, false);

// Service Worker Registration
if ("serviceWorker" in navigator) {
	window.addEventListener("load", () => {
		navigator.serviceWorker
			.register("/sw.js")
			.then((registration) => {
				console.log("SW registered: ", registration);
			})
			.catch((registrationError) => {
				console.log("SW registration failed: ", registrationError);
			});
	});
}

// Old zustand persistence keys; the query cache holds the menu and settings now.
localStorage.removeItem("menu-store");
localStorage.removeItem("staff-access-storage");

ReactDOM.createRoot(document.getElementById("root")).render(
	<React.StrictMode>
		<PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
			<AuthProvider>
				<RouterProvider router={router} />
				<ToastContainer />
				<ConfirmBox />
			</AuthProvider>
		</PersistQueryClientProvider>
	</React.StrictMode>
);
