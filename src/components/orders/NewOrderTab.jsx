import React, { useState, useEffect, useMemo, useRef } from "react";
import {
	Split,
	Copy,
	Check,
	FolderOpen,
	RefreshCw,
	Users,
	Phone,
	MapPin,
	Building2,
	CheckCircle2,
} from "lucide-react";
import ItemNoteModal from "./ItemNoteModal";
import AddonSelectionModal from "./AddonSelectionModal";
import TableSelectionModal from "./TableSelectionModal";
import useMenuStore from "../../stores/menuStore";
import useCustomerStore from "../../stores/customerStore";
import { useAuth } from "../../contexts/AuthContext";
import useOrderStore from "../../stores/orderStore";
import PaymentModal from "../common/PaymentModal";
import WaitingTimeClock from "../common/WaitingTimeClock";
import { showToast } from "../../utils/toastUtils";
import { generateOrderDetailsText } from "../../utils/orderUtils";
import { cartSubtotal, lineTotal } from "../../utils/orderMath";
import { PAYMENT_METHODS } from "../../constants";
import { isBaseItemAvailable } from "../../utils/menuAvailabilityUtils";
import MenuItemCard from "./MenuItemCard";
import { useVersionCheck } from "../../hooks/useVersionCheck";

const NewOrderTab = ({ processOrder, isProcessing }) => {
	// An old page after a deploy may send what the new server rejects: reload first.
	const newVersion = useVersionCheck();
	const { allMenuItems, fetchAllMenuItems } =
		useMenuStore();
	const { role } = useAuth();

	const {
		cart,
		orderType,
		customerInfo,
		tableNumber,
		deliveryFee,
		paymentMethod,
		discountAmount,
		notes,
		drafts,
		isNightMode,
		setOrderType,
		setCustomerInfo,
		setTableNumber,
		setDeliveryFee,
		setPaymentMethod,
		setDiscountAmount,
		setNotes,
		addToCart,
		updateQuantity,
		splitItem,
		updateItemNote,
		clearCart,
		saveCurrentToDraft,
		loadDraft,
		deleteDraft,
		getSubtotal,
		getTotalAmount,
	} = useOrderStore();

	const subtotal = getSubtotal();
	const totalAmount = getTotalAmount();

	const isOrderInvalid = useMemo(() => {
		if (orderType === "delivery" && !customerInfo?.name?.trim()) {
			return true;
		}
		return false;
	}, [orderType, customerInfo?.name]);

	useEffect(() => {
		setOrderType("dine_in");
	}, [setOrderType]);

	const [activeCategory, setActiveCategory] = useState("");

	// Modals State
	const [showNoteModal, setShowNoteModal] = useState(false);
	const [showTableModal, setShowTableModal] = useState(false);
	const [showDraftsModal, setShowDraftsModal] = useState(false);
	const [activeItemForNote, setActiveItemForNote] = useState(null);
	const [showAddonModal, setShowAddonModal] = useState(false);
	const [itemForAddon, setItemForAddon] = useState(null);

	// Customer Autocomplete State for Delivery Orders
	const { searchCustomers } = useCustomerStore();
	const [customerSuggestions, setCustomerSuggestions] = useState([]);
	const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
	const [isSearchingCustomer, setIsSearchingCustomer] = useState(false);
	const customerDropdownRef = useRef(null);
	const justSelectedCustomerRef = useRef(false);

	// Dismiss customer suggestions when clicking outside
	useEffect(() => {
		const handleClickOutside = (event) => {
			if (
				customerDropdownRef.current &&
				!customerDropdownRef.current.contains(event.target)
			) {
				setShowCustomerSuggestions(false);
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
		};
	}, []);

	// Debounced customer search when typing customer name
	useEffect(() => {
		if (orderType !== "delivery") {
			setCustomerSuggestions([]);
			setShowCustomerSuggestions(false);
			return;
		}
		if (justSelectedCustomerRef.current) {
			justSelectedCustomerRef.current = false;
			return;
		}
		const query = customerInfo?.name?.trim();
		if (!query || query.length < 1) {
			setCustomerSuggestions([]);
			setShowCustomerSuggestions(false);
			return;
		}

		const timer = setTimeout(async () => {
			setIsSearchingCustomer(true);
			try {
				const results = await searchCustomers(query);
				setCustomerSuggestions(results || []);
				setShowCustomerSuggestions((results || []).length > 0);
			} catch (err) {
				console.error("Error searching customers:", err);
			} finally {
				setIsSearchingCustomer(false);
			}
		}, 250);

		return () => clearTimeout(timer);
	}, [customerInfo?.name, orderType, searchCustomers]);

	const handleSelectCustomer = (cust) => {
		justSelectedCustomerRef.current = true;
		setShowCustomerSuggestions(false);
		setCustomerSuggestions([]);
		setCustomerInfo((prev) => ({
			...prev,
			name: cust.name || "",
			phone: cust.phone || "",
			address: cust.delivery_address || "",
			buildingInfo: cust.building_info || "",
			customerId: cust.id,
		}));

		showToast.info("Customer details auto-filled");
	};

	const toggleNightMode = () => {
		const store = useOrderStore.getState();
		if (typeof store.toggleNightMode === "function") {
			store.toggleNightMode();
		} else if (typeof store.setIsNightMode === "function") {
			store.setIsNightMode(!store.isNightMode);
		} else {
			useOrderStore.setState({ isNightMode: !store.isNightMode });
		}
	};

	const handleItemClick = (item) => {
		const isAvailable = isBaseItemAvailable(item);
		if (!isAvailable) return;

		// Combos are expanded into their members by the server.
		if (!item.isCombo && item.extras?.length > 0) {
			setItemForAddon(item);
			setShowAddonModal(true);
			return;
		}
		addToCart(item);
	};

	const handleConfirmAddon = ({ note, extras, quantity }) => {
		if (itemForAddon) {
			addToCart(itemForAddon, { note, extras, quantity });
		}
		setShowAddonModal(false);
		setItemForAddon(null);
	};

	// Payment Confirmation Modal State
	const [showPaymentModal, setShowPaymentModal] = useState(false);
	const [pendingPaymentMethod, setPendingPaymentMethod] = useState(null);
	const [isCopied, setIsCopied] = useState(false);

	const combos = useMemo(
		() =>
			allMenuItems.filter(
				(item) => item.is_combo === true && item.combo_type === "fixed"
			),
		[allMenuItems]
	);

	const menuItems = useMemo(
		() =>
			allMenuItems.filter(
				(i) => i.is_regular && !i.is_combo
			),
		[allMenuItems]
	);

	useEffect(() => {
		// Always fetch to ensure we have the latest data and extras
		fetchAllMenuItems();
	}, [fetchAllMenuItems]);

	// Dynamically get categories from the actual data
	const categories = React.useMemo(() => {
		const nightFilteredMenuItems = isNightMode
			? menuItems.filter(
					(item) => Array.isArray(item.tags) && item.tags.includes("night")
			  )
			: menuItems;

		const nightFilteredCombos = isNightMode
			? combos.filter(
					(item) => Array.isArray(item.tags) && item.tags.includes("night")
			  )
			: combos;

		const regularCategories = [
			...new Set(nightFilteredMenuItems.map((item) => item.category)),
		];

		const allCategories = [];

		if (nightFilteredCombos.length > 0) {
			allCategories.push("Combos");
		}

		return [...allCategories, ...regularCategories];
	}, [menuItems, combos, isNightMode]);

	const filteredItems = React.useMemo(() => {
		let items = [];
		if (activeCategory === "Combos") {
			items = combos.map((c) => ({
				...c,
				isCombo: true,
			}));
		} else {
			items = menuItems.filter((item) => item.category === activeCategory);
		}

		if (isNightMode) {
			return items.filter(
				(item) => Array.isArray(item.tags) && item.tags.includes("night")
			);
		}
		return items;
	}, [menuItems, activeCategory, combos, isNightMode]);

	// Set default category to the first available one
	React.useEffect(() => {
		if (categories.length > 0 && !categories.includes(activeCategory)) {
			setActiveCategory(categories[0]);
		}
	}, [categories, activeCategory]);

	// Item Note Modal Logic
	const openNoteModal = (item) => {
		// IMPORTANT: Match with master list to get full data including extras
		const masterItem = allMenuItems.find((m) => m.id === item.menu_item_id);

		setActiveItemForNote({
			...item,
			id: item.menu_item_id,
			extra_options: masterItem?.extras || [],
			quick_note_ids: masterItem?.quick_note_ids || [],
		});
		setShowNoteModal(true);
	};

	const handleSaveNote = ({ note, extras }) => {
		updateItemNote(activeItemForNote.cart_id, { note, extras });
		setShowNoteModal(false);
		setActiveItemForNote(null);
	};

	const handlePaymentConfirm = () => {
		setPaymentMethod(pendingPaymentMethod);
		setShowPaymentModal(false);
	};

	const handlePaymentMethodClick = (method) => {
		if (method === "cash" || method === "qr") {
			setPendingPaymentMethod(method);
			setShowPaymentModal(true);
		} else {
			setPaymentMethod(method);
		}
	};

	const handleCopyOrder = () => {
		if (cart.length === 0) return;

		const text = generateOrderDetailsText({
			cart,
			customerInfo,
			orderType,
			tableNumber,
			subtotal,
			discountAmount,
			deliveryFee,
			totalAmount,
			notes,
		});

		navigator.clipboard.writeText(text).then(() => {
			setIsCopied(true);
			showToast.success("Order copied to clipboard!");
			setTimeout(() => setIsCopied(false), 2000);
		});
	};

	const handleOrderTypeToggle = (type) => {
		// If clicking the same type, it toggles off to dine_in
		if (orderType === type) {
			setOrderType("dine_in");
		} else {
			setOrderType(type);
		}
	};

	const visibleOrderTypes = [];
	if (role) {
		visibleOrderTypes.push("takeaway", "delivery");
	}

	return (
		<div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
			{/* Left: Menu Items */}
			<div className="lg:col-span-3">
				{/* Order Type Selection */}
				<div className="bg-base-200 p-4 rounded-lg mb-4 md:flex justify-between items-center">
					<label className="label mb-1 md:mb-0">
						<span className="label-text text-accent font-semibold">
							Order Type
						</span>
					</label>
					<div className="flex gap-2">
						{visibleOrderTypes.map((type) => (
							<button
								key={type}
								className={`btn btn-sm active:scale-95 transition-transform duration-100 ease-out ${
									orderType === type ? "btn-primary" : "btn-outline"
								}`}
								onClick={() => handleOrderTypeToggle(type)}>
								{type === "takeaway" ? "Takeaway" : "Delivery"}
							</button>
						))}
						<button
							type="button"
							className="btn btn-sm btn-outline btn-secondary gap-1 active:scale-95 transition-transform duration-100 ease-out"
							onClick={() => setShowDraftsModal(true)}>
							<FolderOpen className="w-4 h-4" />
							Drafts
							{drafts.length > 0 && (
								<span className="badge badge-secondary badge-sm font-bold">
									{drafts.length}
								</span>
							)}
						</button>
						<button
							type="button"
							className="btn btn-sm btn-ghost gap-1 active:scale-95 transition-transform duration-100 ease-out opacity-70 hover:opacity-100"
							onClick={() => fetchAllMenuItems()}
							title="Refresh menu items">
							<RefreshCw className="w-3.5 h-3.5" />
							<span className="hidden sm:inline text-xs">Sync Menu</span>
						</button>
					</div>
				</div>

				{/* Customer Info for Delivery */}
				{orderType === "delivery" && (
					<div className="bg-base-200 p-4 rounded-lg mb-4">
						<div className="space-y-2">
							<div className="relative" ref={customerDropdownRef}>
								<div className="relative">
									<input
										type="text"
										placeholder="Customer Name (Required)"
										className={`input input-bordered w-full pr-16 ${
											orderType === "delivery" && !customerInfo?.name?.trim()
												? "border-error/45 focus:border-error"
												: ""
										}`}
										value={customerInfo?.name || ""}
										onChange={(e) => {
											justSelectedCustomerRef.current = false;
											setCustomerInfo((prev) => ({
												...prev,
												name: e.target.value,
												customerId: null,
											}));
											setShowCustomerSuggestions(true);
										}}
										onFocus={() => {
											if (customerSuggestions.length > 0) {
												setShowCustomerSuggestions(true);
											}
										}}
									/>
									{isSearchingCustomer && (
										<span className="absolute right-3 top-1/2 -translate-y-1/2 loading loading-spinner loading-xs text-base-content/40" />
									)}
									{customerInfo?.customerId && !isSearchingCustomer && (
										<span className="badge badge-success badge-sm absolute right-3 top-1/2 -translate-y-1/2 gap-1 text-[11px] font-medium">
											<CheckCircle2 className="w-3 h-3" />
											Linked
										</span>
									)}
								</div>

								{/* Customer Suggestions Dropdown */}
								{showCustomerSuggestions && customerSuggestions.length > 0 && (
									<ul className="absolute z-50 left-0 right-0 mt-1 bg-base-100 border border-base-300 rounded-xl shadow-2xl max-h-60 overflow-y-auto p-1 divide-y divide-base-200">
										{customerSuggestions.map((cust) => (
											<li
												key={cust.id}
												onClick={() => handleSelectCustomer(cust)}
												className="p-2.5 hover:bg-base-200 cursor-pointer rounded-lg transition-colors flex flex-col gap-1 text-left"
											>
												<div className="flex items-center justify-between gap-2">
													<span className="font-semibold text-sm text-base-content flex items-center gap-1.5">
														<Users className="w-3.5 h-3.5 text-primary" />
														{cust.name}
													</span>
													{cust.total_orders > 0 && (
														<span className="badge badge-sm badge-ghost text-[11px]">
															{cust.total_orders}{" "}
															{cust.total_orders === 1 ? "order" : "orders"}
														</span>
													)}
												</div>
												<div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-base-content/70">
													{cust.phone && (
														<span className="flex items-center gap-1">
															<Phone className="w-3 h-3 text-base-content/50" />
															{cust.phone}
														</span>
													)}
													{cust.delivery_address && (
														<span className="flex items-center gap-1 truncate max-w-[220px]">
															<MapPin className="w-3 h-3 text-base-content/50" />
															{cust.delivery_address}
														</span>
													)}
													{cust.building_info && (
														<span className="flex items-center gap-1 truncate max-w-[220px] text-base-content/60">
															<Building2 className="w-3 h-3 text-base-content/50" />
															{cust.building_info}
														</span>
													)}
												</div>
												{cust.default_notes && (
													<span className="text-xs text-primary/90 italic truncate">
														📝 {cust.default_notes}
													</span>
												)}
											</li>
										))}
									</ul>
								)}
							</div>

							<input
								type="tel"
								placeholder="Phone Number"
								className="input input-bordered w-full"
								value={customerInfo?.phone || ""}
								onChange={(e) =>
									setCustomerInfo((prev) => ({
										...prev,
										phone: e.target.value,
									}))
								}
							/>
							<input
								type="text"
								placeholder="Building Info (Optional - Room, Floor, Landmark)"
								className="input input-bordered w-full"
								value={customerInfo?.buildingInfo || ""}
								onChange={(e) =>
									setCustomerInfo((prev) => ({
										...prev,
										buildingInfo: e.target.value,
									}))
								}
							/>
							<textarea
								placeholder="Delivery Address"
								className="textarea textarea-bordered w-full"
								value={customerInfo?.address || ""}
								onChange={(e) =>
									setCustomerInfo((prev) => ({
										...prev,
										address: e.target.value,
									}))
								}
							/>
						</div>
					</div>
				)}

				{/* Customer Info for Takeaway (Name only) */}
				{orderType === "takeaway" && (
					<div className="bg-base-200 p-4 rounded-lg mb-4">
						<input
							type="text"
							placeholder="Customer Name (Optional)"
							className="input input-bordered w-full"
							value={customerInfo.name}
							onChange={(e) =>
								setCustomerInfo((prev) => ({ ...prev, name: e.target.value }))
							}
						/>
					</div>
				)}

				{/* Menu Categories & Night Mode Toggle */}
				<div className="flex justify-between items-center gap-2 mb-4">
					<div className="flex gap-2 overflow-x-auto pb-2 flex-grow">
						{categories.map((category) => (
							<button
								key={category}
								className={`btn btn-sm whitespace-nowrap active:scale-95 transition-transform duration-100 ease-out ${
									activeCategory === category ? "btn-primary" : "btn-outline"
								}`}
								onClick={() => setActiveCategory(category)}>
								{category}
							</button>
						))}
					</div>

					{/* Night Menu Mode Toggle */}
					<button
						type="button"
						onClick={toggleNightMode}
						className={`btn btn-sm flex-shrink-0 gap-1.5 transition-all duration-300 rounded-full px-3 sm:px-4 border inline-flex ${
							isNightMode
								? "bg-slate-900 hover:bg-slate-800 text-yellow-300 border-indigo-500 shadow-md shadow-indigo-500/30"
								: "btn-outline border-base-300 text-base-content/75 hover:bg-base-200"
						}`}
						title="Toggle Night Menu Mode">
						{isNightMode ? (
							<span className="animate-pulse">🌙</span>
						) : (
							<span>☀️</span>
						)}
					</button>
				</div>

				{/* Menu Items Grid */}
				<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
					{filteredItems.length > 0 ? (
						filteredItems.map((item) => (
							<MenuItemCard
								key={item.id}
								item={item}
								allMenuItems={allMenuItems}
								onClick={handleItemClick}
							/>
						))
					) : (
						<div className="col-span-full text-center py-8 text-base-content/50">
							No items found in {activeCategory}
						</div>
					)}
				</div>
			</div>

			{/* Right: Order Summary */}
			<div className="rounded-lg h-fit col-span-2 sticky top-4 bg-base-200 p-4">
				<div className="flex justify-between items-center mb-4">
					<h2 className="text-lg font-bold">Current Order</h2>
					<button
						className={`btn btn-sm btn-ghost gap-2 ${
							isCopied ? "text-success" : "opacity-60 hover:opacity-100"
						}`}
						onClick={handleCopyOrder}
						disabled={cart.length === 0}
						title="Copy order details">
						{isCopied ? (
							<>
								<Check className="w-4 h-4" />
								<span className="text-xs font-bold">Copied</span>
							</>
						) : (
							<>
								<Copy className="w-4 h-4" />
								<span className="text-xs font-bold">Copy</span>
							</>
						)}
					</button>
				</div>

				{/* Cart Items */}
				<div className="space-y-2 mb-4 max-h-[50vh] overflow-y-auto">
					{cart.map((item) => (
						<div
							key={item.cart_id}
							className={`bg-base-100 p-2 rounded-lg border shadow-sm ${
								item.is_combo
									? "border-primary/20 bg-primary/5"
									: "border-base-300"
							}`}>
							<div className="flex justify-between items-start mb-1">
								<div className="flex-1">
									<div className="font-medium text-sm leading-tight">
										{item.name_burmese}
									</div>
									<div className="text-[10px] text-base-content/70 mt-1">
										฿{lineTotal(item) / item.quantity} × {item.quantity} = ฿
										{lineTotal(item)}
									</div>
									{item.extras.length > 0 && (
										<div className="text-[10px] text-primary font-semibold mt-0.5">
											+ {item.extras.map((e) => e.name_burmese).join(", ")}
										</div>
									)}
								</div>
								<div className="flex items-center gap-1 bg-base-200 rounded-full px-1">
									<button
										className="btn btn-xs btn-circle btn-ghost active:scale-90 transition-transform duration-100 ease-out"
										onClick={() => updateQuantity(item.cart_id, -1)}>
										-
									</button>
									<span className="font-mono text-xs w-4 text-center">
										{item.quantity}
									</span>
									<button
										className="btn btn-xs btn-circle btn-ghost active:scale-90 transition-transform duration-100 ease-out"
										onClick={() => updateQuantity(item.cart_id, 1)}>
										+
									</button>
								</div>
							</div>

							{/* Note & Split Actions */}
							<div className="mt-2 flex gap-1 items-center">
								{/* Split Button - Only show if quantity > 1 */}
								{item.quantity > 1 && (
									<button
										className="btn btn-sm text-accent hover:bg-primary hover:text-white border-none"
										title="Split into separate lines"
										onClick={() => splitItem(item.cart_id)}>
										<Split className="w-3.5 h-3.5" />
									</button>
								)}

								<div className="flex-1">
									{item.note && (
										<div className="text-[10px] text-accent font-bold mb-1 line-clamp-1 italic px-1">
											"{item.note}"
										</div>
									)}
									<button
										className={`btn btn-sm w-full justify-start gap-2 ${
											item.note || item.extras.length
												? "btn-accent btn-outline"
												: "btn-ghost border-base-300"
										}`}
										onClick={() => openNoteModal(item)}>
										<span className="text-[10px]">
											{item.note || item.extras.length ? "Edit Note" : "+ Add Note"}
										</span>
									</button>
								</div>
							</div>
						</div>
					))}
					{cart.length === 0 && (
						<div className="text-center text-base-content/50 py-8 text-sm">
							No items added
						</div>
					)}
				</div>

				{/* Totals */}
				<div className="border-t border-base-300 pt-4 space-y-2">
					<div className="flex justify-between text-sm">
						<span>Subtotal:</span>
						<span>฿{subtotal.toFixed(2)}</span>
					</div>
					<div className="flex justify-between text-sm">
						<span>Discount:</span>
						<div className="flex items-center gap-2">
							<input
								type="number"
								className="input input-bordered input-xs w-20"
								value={discountAmount === 0 ? "" : discountAmount}
								placeholder="0"
								onChange={(e) => {
									const val = e.target.value;
									setDiscountAmount(val === "" ? 0 : Number(val));
								}}
								min="0"
								max={subtotal}
							/>
							<span>฿</span>
						</div>
					</div>
					{orderType === "delivery" && (
						<div className="flex justify-between text-sm text-accent">
							<span className="font-bold">Delivery Fee:</span>
							<div className="flex items-center gap-2">
								<input
									type="number"
									className="input input-bordered input-accent input-xs w-20 font-bold"
									value={deliveryFee === 0 ? "" : deliveryFee}
									placeholder="0"
									onChange={(e) => {
										const val = e.target.value;
										setDeliveryFee(val === "" ? 0 : Number(val));
									}}
									min="0"
								/>
								<span>฿</span>
							</div>
						</div>
					)}
					<div className="flex justify-between font-bold text-lg border-t border-base-300 pt-2">
						<span>Total:</span>
						<span>฿{totalAmount.toFixed(2)}</span>
					</div>
				</div>

				{/* Table Selection for Dine In & Takeaway */}
				{(orderType === "dine_in" || orderType === "takeaway") && (
					<div className="mt-3">
						<button
							className="btn btn-secondary btn-sm w-full text-white active:scale-95 transition-transform duration-100 ease-out"
							onClick={() => setShowTableModal(true)}>
							{tableNumber ? `Table ${tableNumber}` : "Select Table"}
						</button>
					</div>
				)}

				{/* Payment Method */}
				<div className="mt-4">
					<label className="label py-1">
						<span className="label-text font-semibold text-xs">
							Payment Method
						</span>
					</label>
					<div className="flex gap-1">
						{["unpaid", ...PAYMENT_METHODS].map((method) => (
							<button
								key={method}
								className={`btn btn-sm flex-1 active:scale-95 transition-transform duration-100 ease-out ${
									paymentMethod === method ? "btn-primary" : "btn-outline"
								}`}
								onClick={() => handlePaymentMethodClick(method)}>
								{method === "unpaid"
									? "Unpaid"
									: method === "cash"
									? "Cash"
									: "QR"}
							</button>
						))}
					</div>
				</div>

				{/* Secondary Order Type Selection */}
				<div className="mt-4">
					<label className="label py-1">
						<span className="label-text font-semibold text-xs">Order Type</span>
					</label>
					<div className="flex gap-1">
						{visibleOrderTypes.map((type) => (
							<button
								key={type}
								className={`btn btn-sm flex-1 active:scale-95 transition-transform duration-100 ease-out ${
									orderType === type ? "btn-primary" : "btn-outline"
								}`}
								onClick={() => handleOrderTypeToggle(type)}>
								{type === "takeaway" ? "Takeaway" : "Delivery"}
							</button>
						))}
					</div>
				</div>

				{/* Order Notes */}
				<div className="mt-4">
					<label className="label py-1">
						<span className="label-text text-xs">Order Notes</span>
					</label>
					<textarea
						className="textarea textarea-bordered textarea-xs w-full"
						placeholder="General instructions..."
						rows="2"
						value={notes}
						onChange={(e) => setNotes(e.target.value)}
					/>
				</div>

				{/* Kitchen Waiting Time Indicator */}
				<div className="mt-3">
					<WaitingTimeClock className="w-full shadow-xs" />
				</div>

				{/* Action Buttons */}
				<div className="mt-4 space-y-2">
					<button
						className="btn btn-primary w-full active:scale-95 transition-transform duration-100 ease-out"
						disabled={cart.length === 0 || isProcessing || isOrderInvalid || newVersion}
						onClick={processOrder}>
						{newVersion ? (
							"Reload to place orders"
						) : isProcessing ? (
							<>
								<span className="loading loading-spinner loading-xs"></span>
								Processing...
							</>
						) : (
							`Process Order - ฿${totalAmount.toFixed(2)}`
						)}
					</button>
					<button
						className="btn btn-outline btn-xs w-full active:scale-95 transition-transform duration-100 ease-out"
						onClick={clearCart}
						disabled={isProcessing}>
						Clear Order
					</button>
					<button
						className="btn btn-secondary btn-outline btn-xs w-full mt-2 active:scale-95 transition-transform duration-100 ease-out"
						onClick={saveCurrentToDraft}
						disabled={cart.length === 0 || isProcessing || isOrderInvalid}>
						Save to Draft
					</button>
				</div>
			</div>

			{/* Item Note Modal */}
			<ItemNoteModal
				show={showNoteModal}
				item={activeItemForNote}
				onClose={() => setShowNoteModal(false)}
				onSave={handleSaveNote}
			/>

			{/* Table Selection Modal */}
			<TableSelectionModal
				show={showTableModal}
				onClose={() => setShowTableModal(false)}
				onSelect={(num) => {
					setTableNumber(num);
					setShowTableModal(false);
				}}
				selectedTable={tableNumber}
			/>

			{/* Payment Confirmation Modal */}
			<PaymentModal
				isOpen={showPaymentModal}
				onClose={() => setShowPaymentModal(false)}
				onConfirm={handlePaymentConfirm}
				amount={totalAmount}
				paymentMethod={pendingPaymentMethod}
			/>

			{/* Drafts Modal */}
			{showDraftsModal && (
				<div className="modal modal-open z-50">
					<div className="modal-box max-w-4xl p-0 overflow-hidden bg-base-100">
						<div className="p-4 bg-base-200 border-b border-base-300 flex justify-between items-center">
							<h3 className="font-bold text-lg flex items-center gap-2">
								<FolderOpen className="w-5 h-5 text-secondary" /> Local Drafts /
								Parked Orders
							</h3>
							<button
								className="btn btn-sm btn-circle btn-ghost"
								onClick={() => setShowDraftsModal(false)}>
								✕
							</button>
						</div>

						<div className="p-6 max-h-[70vh] overflow-y-auto">
							{drafts.length > 0 ? (
								<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
									{drafts.map((draft) => {
										const timeElapsed = Math.floor(
											(new Date() - new Date(draft.created_at)) / 60000
										);
										return (
											<div
												key={draft.id}
												className="card border-2 border-secondary/20 bg-base-100 hover:border-secondary transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-95 group relative">
												{/* Delete Button */}
												<button
													className="absolute top-2 right-2 btn btn-circle btn-xs btn-error z-10 text-white"
													onClick={(e) => {
														e.stopPropagation();
														deleteDraft(draft.id);
														showToast.success("Draft deleted");
													}}
													title="Delete draft">
													✕
												</button>

												<div
													className="card-body p-4 relative"
													onClick={() => {
														loadDraft(draft);
														setShowDraftsModal(false);
														showToast.success("Loaded draft into POS");
													}}>
													<div className="text-[10px] opacity-40 font-mono mb-1">
														{timeElapsed}m ago
													</div>

													<div className="flex items-center gap-2 mb-2">
														<div
															className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm
															${
																draft.orderType === "dine_in"
																	? "bg-primary text-primary-content"
																	: draft.orderType === "delivery"
																	? "bg-accent text-accent-content"
																	: "bg-secondary text-secondary-content"
															}`}>
															{draft.tableNumber ||
																draft.customerInfo?.name
																	?.substring(0, 2)
																	.toUpperCase() ||
																"?"}
														</div>
														<div className="flex-1 min-w-0">
															<div className="text-xs font-bold truncate">
																{draft.customerInfo?.name ||
																	(draft.orderType === "dine_in"
																		? `Table ${draft.tableNumber}`
																		: draft.orderType.toUpperCase())}
															</div>
															<div className="text-[10px] opacity-50 font-mono">
																Draft
															</div>
														</div>
													</div>

													<div className="text-xs space-y-1 mb-3 flex-1">
														<div className="opacity-70 font-semibold line-clamp-2">
															{draft.cart
																.map(
																	(item) =>
																		`${item.quantity}x ${item.name_burmese}`
																)
																.join(", ")}
														</div>
														{draft.notes && (
															<div className="text-[10px] text-accent truncate italic">
																"{draft.notes}"
															</div>
														)}
													</div>

													<div className="flex justify-between items-center mt-auto pt-2 border-t border-base-200">
														<span className="font-bold text-primary text-sm">
															฿
															{cartSubtotal(
																// drafts parked before order_lines carry `price`
																draft.cart.map((l) => ({ ...l, unit_price: l.unit_price ?? l.price }))
															)}
														</span>
														<span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold bg-secondary/20 text-secondary">
															DRAFT
														</span>
													</div>
												</div>
											</div>
										);
									})}
								</div>
							) : (
								<div className="text-center py-12 opacity-50">
									<FolderOpen className="w-12 h-12 mx-auto mb-2 opacity-30" />
									<p>No parked drafts available.</p>
								</div>
							)}
						</div>
					</div>
					<div
						className="modal-backdrop bg-black/50"
						onClick={() => setShowDraftsModal(false)}></div>
				</div>
			)}
			{/* Add-on Selection Modal */}
			<AddonSelectionModal
				isOpen={showAddonModal}
				onClose={() => {
					setShowAddonModal(false);
					setItemForAddon(null);
				}}
				onConfirm={handleConfirmAddon}
				item={itemForAddon}
			/>
		</div>
	);
};

export default NewOrderTab;
