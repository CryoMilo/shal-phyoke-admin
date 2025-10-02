import { Plus, Trash2, Upload, X } from "lucide-react";
import { useState } from "react";

// Extracted Modal Component
export const SubscriberModal = ({
	editingSubscriber,
	showModal,
	onClose,
	onSubmit,
	register,
	errors,
	plans,
	selectedPlanInstances,
	onAddPlan,
	onRemovePlan,
	onUpdatePlan,
}) => {
	const [imagePreview, setImagePreview] = useState(
		editingSubscriber?.image_url || ""
	);
	const [imageFile, setImageFile] = useState(null);

	if (!showModal) return null;

	const handleImageChange = (e) => {
		const file = e.target.files[0];
		if (file) {
			setImageFile(file);
			const previewUrl = URL.createObjectURL(file);
			setImagePreview(previewUrl);
		}
	};

	const removeImage = () => {
		setImagePreview("");
		setImageFile(null);
	};

	const handleFormSubmit = async (data) => {
		// You'll need to handle the image upload in your onSubmit function
		// Pass imageFile along with the form data
		onSubmit(data, imageFile);
	};

	return (
		<div className="modal modal-open">
			<div className="modal-box w-11/12 max-w-4xl max-h-[90vh] overflow-y-auto">
				<h3 className="font-bold text-lg mb-6">
					{editingSubscriber ? "Edit Subscriber" : "Add New Subscriber"}
				</h3>

				<form onSubmit={handleFormSubmit} className="space-y-6">
					{/* Profile Image & Basic Info */}
					<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
						{/* Profile Image Upload */}
						<div className="lg:col-span-1">
							<div className="card bg-base-200 h-full">
								<div className="card-body">
									<h4 className="font-semibold mb-4">Profile Image</h4>
									<div className="space-y-4">
										{/* Image Preview */}
										<div className="flex justify-center">
											<div className="avatar">
												<div className="w-32 h-32 rounded-lg relative">
													{imagePreview ? (
														<>
															<img
																src={imagePreview}
																alt="Profile preview"
																className="rounded-lg object-cover w-full h-full"
															/>
															<button
																type="button"
																onClick={removeImage}
																className="absolute -top-2 -right-2 btn btn-circle btn-xs btn-error">
																<X className="w-3 h-3" />
															</button>
														</>
													) : (
														<div className="w-full h-full rounded-lg bg-base-300 flex items-center justify-center">
															<span className="text-base-content/50 text-sm">
																No image
															</span>
														</div>
													)}
												</div>
											</div>
										</div>

										{/* Upload Button */}
										<div className="form-control">
											<label className="label cursor-pointer justify-center">
												<span className="btn btn-outline btn-sm">
													<Upload className="w-4 h-4 mr-2" />
													Upload Image
													<input
														type="file"
														className="hidden"
														accept="image/*"
														onChange={handleImageChange}
													/>
												</span>
											</label>
											<label className="label">
												<span className="label-text-alt text-center">
													JPG, PNG, WEBP (Max 5MB)
												</span>
											</label>
										</div>
									</div>
								</div>
							</div>
						</div>

						{/* Basic Information */}
						<div className="lg:col-span-2">
							<div className="card bg-base-200 h-full">
								<div className="card-body">
									<h4 className="font-semibold mb-4">Basic Information</h4>
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
										<div className="form-control">
											<label className="label">
												<span className="label-text">Name *</span>
											</label>
											<input
												{...register("name")}
												className="input input-bordered"
												placeholder="Enter customer name"
											/>
											{errors.name && (
												<span className="text-red-500 text-sm mt-1">
													{errors.name.message}
												</span>
											)}
										</div>

										<div className="form-control">
											<label className="label">
												<span className="label-text">LINE ID</span>
											</label>
											<input
												{...register("line_id")}
												className="input input-bordered"
												placeholder="LINE user ID (optional)"
											/>
										</div>

										<div className="form-control">
											<label className="label">
												<span className="label-text">Phone Number *</span>
											</label>
											<input
												{...register("phone_number")}
												className="input input-bordered"
												placeholder="+66-xxx-xxx-xxx"
											/>
											{errors.phone_number && (
												<span className="text-red-500 text-sm mt-1">
													{errors.phone_number.message}
												</span>
											)}
										</div>

										<div className="form-control">
											<label className="label cursor-pointer justify-start gap-3 pt-4">
												<input
													{...register("is_active")}
													type="checkbox"
													className="toggle toggle-primary"
												/>
												<span className="label-text font-medium">
													Active Subscription
												</span>
											</label>
										</div>
									</div>

									<div className="form-control mt-4">
										<label className="label">
											<span className="label-text">Delivery Address *</span>
										</label>
										<textarea
											{...register("delivery_address")}
											className="textarea textarea-bordered"
											placeholder="Enter delivery address"
											rows="3"
										/>
										{errors.delivery_address && (
											<span className="text-red-500 text-sm mt-1">
												{errors.delivery_address.message}
											</span>
										)}
									</div>

									<div className="form-control mt-4">
										<label className="label">
											<span className="label-text">Special Instructions</span>
										</label>
										<textarea
											{...register("special_instructions")}
											className="textarea textarea-bordered"
											placeholder="Any special dietary requirements or instructions"
											rows="2"
										/>
									</div>
								</div>
							</div>
						</div>
					</div>

					{/* Subscription Plans */}
					<PlanManagementSection
						plans={plans}
						selectedPlanInstances={selectedPlanInstances}
						onAddPlan={onAddPlan}
						onRemovePlan={onRemovePlan}
						onUpdatePlan={onUpdatePlan}
					/>

					<div className="modal-action">
						<button type="button" className="btn btn-ghost" onClick={onClose}>
							Cancel
						</button>
						<button type="submit" className="btn btn-primary">
							{editingSubscriber ? "Update" : "Add"}
						</button>
					</div>
				</form>
			</div>
		</div>
	);
};
// Extracted Plan Management Component
const PlanManagementSection = ({
	plans,
	selectedPlanInstances,
	onAddPlan,
	onRemovePlan,
	onUpdatePlan,
}) => {
	return (
		<div className="card bg-base-200">
			<div className="card-body p-4">
				<div className="flex justify-between items-center mb-3">
					<h4 className="font-semibold">Subscription Plans *</h4>
					<div className="dropdown dropdown-end">
						<label tabIndex={0} className="btn btn-sm btn-primary">
							<Plus className="w-4 h-4 mr-1" />
							Add Plan
						</label>
						<ul
							tabIndex={0}
							className="dropdown-content z-[1] menu p-2 shadow bg-base-100 rounded-box w-64 max-h-60 overflow-y-auto">
							{plans.map((plan) => (
								<li key={plan.id}>
									<a onClick={() => onAddPlan(plan.id)}>
										<div>
											<div className="font-semibold">{plan.plan_name}</div>
											<div className="text-xs text-gray-500">
												฿{plan.price} | {plan.points_included} points
											</div>
										</div>
									</a>
								</li>
							))}
						</ul>
					</div>
				</div>

				<div className="space-y-3">
					{selectedPlanInstances.map((instance, index) => (
						<PlanInstanceCard
							key={instance.instanceId}
							instance={instance}
							index={index}
							plans={plans}
							onRemove={onRemovePlan}
							onUpdate={onUpdatePlan}
						/>
					))}
				</div>

				{selectedPlanInstances.length === 0 && (
					<div className="alert alert-warning mt-2">
						<span>
							Please add at least one plan using the "Add Plan" button
						</span>
					</div>
				)}
			</div>
		</div>
	);
};

// Extracted Plan Instance Component
const PlanInstanceCard = ({ instance, index, plans, onRemove, onUpdate }) => {
	const plan = plans.find((p) => p.id === instance.planId);

	return (
		<div className="border rounded-lg p-4 bg-base-100">
			<div className="flex items-start gap-3">
				<div className="flex-1">
					<div className="flex items-center justify-between mb-2">
						<div className="flex items-center gap-2">
							<span className="badge badge-neutral">#{index + 1}</span>
							<span className="font-semibold">{plan?.plan_name}</span>
							<span className="badge badge-primary">฿{plan?.price}</span>
						</div>
						<button
							type="button"
							className="btn btn-ghost btn-sm text-red-600"
							onClick={() => onRemove(instance.instanceId)}>
							<Trash2 className="w-4 h-4" />
						</button>
					</div>
					<div className="text-sm text-gray-600 mb-3">
						Main: {plan?.main_dish_choice} | Side: {plan?.side_dish_choice}
					</div>

					<div className="grid grid-cols-1 md:grid-cols-3 gap-3">
						<div className="form-control">
							<label className="label py-1">
								<span className="label-text text-xs">Points</span>
							</label>
							<input
								type="number"
								className="input input-bordered input-sm"
								value={instance.remaining_points || 0}
								onChange={(e) =>
									onUpdate(
										instance.instanceId,
										"remaining_points",
										parseInt(e.target.value) || 0
									)
								}
							/>
						</div>
						<div className="form-control">
							<label className="label py-1">
								<span className="label-text text-xs">Serve Type</span>
							</label>
							<select
								className="select select-bordered select-sm"
								value={instance.serve_type || "Delivery"}
								onChange={(e) =>
									onUpdate(instance.instanceId, "serve_type", e.target.value)
								}>
								<option value="Delivery">Delivery</option>
								<option value="Pickup">Pickup</option>
							</select>
						</div>
						<div className="form-control">
							<label className="label py-1">
								<span className="label-text text-xs">Start Date</span>
							</label>
							<input
								type="date"
								className="input input-bordered input-sm"
								value={instance.subscription_start_date || ""}
								onChange={(e) =>
									onUpdate(
										instance.instanceId,
										"subscription_start_date",
										e.target.value
									)
								}
							/>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
};
