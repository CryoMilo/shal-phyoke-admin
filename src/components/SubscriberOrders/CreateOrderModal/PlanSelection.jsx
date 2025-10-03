// components/SubscriberOrders/CreateOrderModal/PlanSelection.jsx
import React from "react";

export const PlanSelection = ({
	selectedSubscriberPlan,
	availablePlans,
	onPlanSelect,
	selectedDay,
}) => {
	const getPlanStatus = (plan) => {
		if (!selectedDay) return { hasOrder: false, message: "Select a day first" };

		const hasOrder =
			selectedDay === "today" ? plan.hasOrderToday : plan.hasOrderTomorrow;
		return {
			hasOrder,
			message: hasOrder ? "Order Exists" : "Available",
		};
	};

	return (
		<div className="form-control">
			<label className="label">
				<span className="label-text font-semibold">
					Select Subscription Plan
				</span>
				<span className="label-text-alt text-warning">
					One order per plan per day
				</span>
			</label>

			<div className="space-y-2">
				{availablePlans.map((plan) => {
					const planDetails = plan.subscription_plans;
					const { hasOrder, message } = getPlanStatus(plan);
					const isSelected = selectedSubscriberPlan?.id === plan.id;
					const isDisabled = !selectedDay || hasOrder;

					return (
						<div
							key={plan.id}
							className={`border rounded-lg p-3 transition-all ${
								isDisabled
									? "bg-gray-100 border-gray-300 opacity-60 cursor-not-allowed"
									: isSelected
									? "border-primary bg-primary/10 cursor-pointer"
									: "border-base-300 hover:border-primary/50 cursor-pointer"
							}`}
							onClick={() => !isDisabled && onPlanSelect(plan.id)}>
							<div className="flex items-center justify-between">
								<div className="flex items-center space-x-3">
									<input
										type="radio"
										checked={isSelected}
										onChange={() => {}}
										disabled={isDisabled}
										className="radio radio-primary"
									/>
									<div>
										<h4 className="font-medium">{planDetails?.plan_name}</h4>
										<div className="text-sm text-gray-600 space-y-1">
											<div>{plan.remaining_points} points remaining</div>
											<div>{plan.serve_type}</div>
											<div>
												{planDetails?.main_dish_choice || 0} main +{" "}
												{planDetails?.side_dish_choice || 0} side
											</div>
										</div>
									</div>
								</div>

								<span
									className={`badge badge-sm ${
										hasOrder ? "badge-warning" : "badge-success"
									}`}>
									{message}
								</span>
							</div>
						</div>
					);
				})}
			</div>

			{selectedSubscriberPlan && (
				<div className="mt-4 p-3 bg-info/10 border border-info/20 rounded-lg">
					<h4 className="font-semibold text-info">Selected Plan</h4>
					<p className="text-sm">
						{selectedSubscriberPlan.subscription_plans?.plan_name} -
						{selectedSubscriberPlan.remaining_points} points -
						{selectedSubscriberPlan.serve_type}
					</p>
					<p className="text-xs mt-1">
						Main:{" "}
						{selectedSubscriberPlan.subscription_plans?.main_dish_choice || 0} |
						Side:{" "}
						{selectedSubscriberPlan.subscription_plans?.side_dish_choice || 0}
					</p>
				</div>
			)}

			{/* Help text */}
			<div className="mt-2 text-xs text-gray-500">
				<p>• Each active plan can have one order per day</p>
				<p>• Plans with existing orders are disabled for that day</p>
				<p>
					• Subscriber can have multiple orders if they have multiple active
					plans
				</p>
			</div>
		</div>
	);
};
