// components/SubscriberOrders/CreateOrderModal.js
import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SubscriberSelection } from "./SubscriberSelection";
import { PlanSelection } from "./PlanSelection";
import { DaySelection } from "./DaySelection";
import { MenuSelection } from "./MenuSelection";
import { OrderOptions } from "./OrderOptions";
import { subscriberOrderSchema } from "../../../validations/subscriberOrderSchema";
import { useOrderCreationStore } from "../../../stores/subscriberOrderStore";
import useSubscribersStore from "../../../stores/useSubscriberStore";

export const CreateOrderModal = ({ showModal, onClose, onOrderCreated }) => {
	const {
		selectedSubscriber,
		selectedSubscriberPlan,
		selectedDay,
		selectedMenuItems,
		availableSelections,
		usedSelections,
		isAfter10AM,
		setSelectedSubscriber,
		setSelectedSubscriberPlan,
		setSelectedDay,
		toggleMenuItemSelection,
		isValidSelection,
		resetSelections,
		createOrder,
		getAvailablePlans,
		todayMenuItems,
		tomorrowMenuItems,
		checkTimeRestriction,
	} = useOrderCreationStore();

	const { subscribers } = useSubscribersStore();

	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
		setValue,
		reset,
		watch,
		trigger,
	} = useForm({
		resolver: zodResolver(subscriberOrderSchema),
		defaultValues: {
			subscriber_id: "",
			subscriber_plan_id: "",
			day_selection: "",
			menu_selections: [],
			eat_in: false,
			note: "",
		},
		mode: "onChange",
	});

	const watchSubscriberId = watch("subscriber_id");
	const activeSubscribers = subscribers.filter((sub) => sub.is_active);
	const availablePlans = getAvailablePlans();

	// Check time restriction when modal opens
	React.useEffect(() => {
		if (showModal) {
			checkTimeRestriction();
		}
	}, [showModal, checkTimeRestriction]);

	const handleSubscriberChange = async (subscriberId) => {
		const subscriber = activeSubscribers.find((s) => s.id === subscriberId);
		if (!subscriber) return;

		await setSelectedSubscriber(subscriber);
		setValue("subscriber_id", subscriberId, { shouldValidate: true });
		setValue("subscriber_plan_id", "", { shouldValidate: true });
		setValue("day_selection", "", { shouldValidate: true });
		setValue("menu_selections", [], { shouldValidate: true });
		await trigger();
	};

	const handlePlanSelect = async (planId) => {
		await setSelectedSubscriberPlan(planId);
		setValue("subscriber_plan_id", planId, { shouldValidate: true });
		setValue("menu_selections", [], { shouldValidate: true });
		await trigger();
	};

	const handleDayChange = async (day) => {
		await setSelectedDay(day);
		setValue("day_selection", day, { shouldValidate: true });
		setValue("menu_selections", [], { shouldValidate: true });
		await trigger();
	};

	const toggleMenuItemSelectionSmart = (menuItem) => {
		if (!selectedSubscriberPlan) return;

		const isSelected = selectedMenuItems.some((s) => s.id === menuItem.id);

		if (isSelected) {
			toggleMenuItemSelection(menuItem);
		} else {
			// Check if we can select more items
			if (usedSelections.total >= availableSelections.total) {
				alert(`You can only select ${availableSelections.total} items total`);
				return;
			}

			// Auto-determine type based on what's available
			let type = "side_dish";
			if (usedSelections.main_dish < availableSelections.main_dish) {
				type = "main_dish";
			} else if (usedSelections.side_dish < availableSelections.side_dish) {
				type = "side_dish";
			} else {
				alert("No more selections available for this type");
				return;
			}

			toggleMenuItemSelection({ ...menuItem, type });
		}

		// Update form value
		const currentIds = selectedMenuItems.map((i) => i.id);
		setValue("menu_selections", currentIds, { shouldValidate: true });
		trigger("menu_selections");
	};

	const onSubmit = async (formData) => {
		if (!isValidSelection()) {
			alert("Please complete your selection");
			return;
		}

		try {
			// Ensure all form values are set correctly
			setValue("subscriber_plan_id", selectedSubscriberPlan?.id, {
				shouldValidate: true,
			});
			setValue(
				"menu_selections",
				selectedMenuItems.map((item) => item.id),
				{ shouldValidate: true }
			);

			// Final validation check
			const isValid = await trigger();
			if (!isValid) {
				alert("Please fix the validation errors before submitting");
				return;
			}

			await createOrder();
			await onOrderCreated();
			resetSelections();
			reset();
			onClose();
			alert("Order created successfully!");
		} catch (err) {
			console.error("Error creating order:", err);
			alert("Error creating order: " + (err.message || "Unknown error"));
		}
	};

	const closeModal = () => {
		onClose();
		reset();
		resetSelections();
	};

	if (!showModal) return null;

	return (
		<dialog
			className={`modal ${showModal ? "modal-open" : ""}`}
			id="create-order-modal">
			<div className="modal-box max-w-2xl max-h-[90vh] overflow-y-auto">
				<div className="flex justify-between items-center mb-6">
					<h3 className="text-xl font-bold">Create Subscriber Order</h3>
					<button
						type="button"
						onClick={closeModal}
						className="btn btn-sm btn-circle btn-ghost">
						✕
					</button>
				</div>

				<form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
					<SubscriberSelection
						register={register}
						errors={errors}
						activeSubscribers={activeSubscribers}
						onSubscriberChange={handleSubscriberChange}
						watchSubscriberId={watchSubscriberId}
					/>

					{/* Plan Selection - Show when subscriber is selected */}
					{watchSubscriberId && availablePlans.length > 0 && (
						<PlanSelection
							selectedSubscriberPlan={selectedSubscriberPlan}
							availablePlans={availablePlans}
							onPlanSelect={handlePlanSelect}
							selectedDay={selectedDay}
						/>
					)}

					{/* Show warning if no active plans */}
					{watchSubscriberId && availablePlans.length === 0 && (
						<div className="alert alert-error">
							<div>
								<h4 className="font-semibold">No Active Plans</h4>
								<p className="text-sm">
									This subscriber doesn't have any active subscription plans.
								</p>
							</div>
						</div>
					)}

					{/* Show warning if all plans have orders for selected day */}
					{watchSubscriberId &&
						selectedDay &&
						availablePlans.length > 0 &&
						availablePlans.every((plan) => {
							const hasOrder =
								selectedDay === "today"
									? plan.hasOrderToday
									: plan.hasOrderTomorrow;
							return hasOrder;
						}) && (
							<div className="alert alert-warning">
								<div>
									<h4 className="font-semibold">All Plans Have Orders</h4>
									<p className="text-sm">
										This subscriber already has orders for all active plans on{" "}
										{selectedDay}. Please select a different day.
									</p>
								</div>
							</div>
						)}

					{/* Show selected plan details */}
					{selectedSubscriberPlan && (
						<div className="alert alert-info">
							<div>
								<h4 className="font-semibold">Selected Plan</h4>
								<p className="text-sm">
									{selectedSubscriberPlan.subscription_plans?.plan_name} -
									{selectedSubscriberPlan.remaining_points} points -
									{selectedSubscriberPlan.serve_type}
								</p>
								<p className="text-xs mt-1">
									Main: {availableSelections.main_dish} | Side:{" "}
									{availableSelections.side_dish}
								</p>
								<p className="text-xs mt-1">
									Selected: {usedSelections.main_dish} main +{" "}
									{usedSelections.side_dish} side
								</p>
							</div>
						</div>
					)}

					<DaySelection
						selectedDay={selectedDay}
						isAfter10AM={isAfter10AM}
						onDayChange={handleDayChange}
						selectedSubscriberPlan={selectedSubscriberPlan}
					/>

					<MenuSelection
						selectedDay={selectedDay}
						todayMenuItems={todayMenuItems}
						tomorrowMenuItems={tomorrowMenuItems}
						selectedMenuItems={selectedMenuItems}
						usedSelections={usedSelections}
						availableSelections={availableSelections}
						onMenuItemToggle={toggleMenuItemSelectionSmart}
						errors={errors}
					/>

					<OrderOptions
						register={register}
						selectedDay={selectedDay}
						errors={errors}
					/>

					{/* Display form validation errors */}
					{Object.keys(errors).length > 0 && (
						<div className="alert alert-error">
							<div>
								<h4 className="font-semibold">Form Errors</h4>
								<ul className="text-sm list-disc list-inside">
									{Object.entries(errors).map(([field, error]) => (
										<li key={field}>{error.message}</li>
									))}
								</ul>
							</div>
						</div>
					)}

					<div className="modal-action">
						<button
							type="button"
							onClick={closeModal}
							className="btn btn-ghost">
							Cancel
						</button>
						<button
							type="submit"
							disabled={
								!isValidSelection() ||
								isSubmitting ||
								!selectedSubscriberPlan ||
								Object.keys(errors).length > 0
							}
							className="btn btn-primary">
							{isSubmitting ? (
								<>
									<span className="loading loading-spinner loading-sm"></span>
									Creating...
								</>
							) : (
								"Create Order"
							)}
						</button>
					</div>
				</form>
			</div>

			{/* Backdrop */}
			<div className="modal-backdrop">
				<button type="button" onClick={closeModal}>
					close
				</button>
			</div>
		</dialog>
	);
};
