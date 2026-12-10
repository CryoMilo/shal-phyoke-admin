import React, { useState } from "react";
import { Trash2, AlertTriangle } from "lucide-react";
import { useResetTrips } from "../../queries/trips";

const ResetTripsModal = ({ isOpen, onClose, onSuccess }) => {
	const resetAllTrips = useResetTrips();
	const [isResetting, setIsResetting] = useState(false);

	if (!isOpen) return null;

	const handleConfirm = async () => {
		setIsResetting(true);
		try {
			await resetAllTrips.mutateAsync();
			if (onSuccess) onSuccess();
			onClose();
		} catch {
			// the shared mutation error toast already told the user
		} finally {
			setIsResetting(false);
		}
	};

	return (
		<div className="modal modal-open z-[100]">
			<div className="modal-box max-w-md bg-base-100 border border-base-300 rounded-box shadow-overlay">
				<div className="flex items-center gap-3 text-error mb-4">
					<div className="p-3 rounded-2xl bg-error/10 text-error">
						<Trash2 className="w-6 h-6" />
					</div>
					<div>
						<h3 className="font-bold text-lg text-base-content">
							Reset All Delivery Trips?
						</h3>
						<p className="text-xs text-base-content/60">
							Permanently clears all trip records
						</p>
					</div>
				</div>

				<div className="py-2 text-sm text-base-content/80 space-y-3">
					<p>
						Are you sure you want to delete <strong className="text-error font-bold">all delivery trips</strong> from the database?
					</p>
					<div className="bg-error/10 text-error p-3.5 rounded-2xl text-xs flex items-start gap-2.5 border border-error/20">
						<AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
						<span className="leading-relaxed">
							This will delete all historical and current trip records in the database, and unassign any linked orders. This action cannot be undone.
						</span>
					</div>
				</div>

				<div className="modal-action mt-6 flex justify-end gap-2">
					<button
						type="button"
						onClick={onClose}
						className="btn btn-sm border-0 bg-base-300/70 hover:bg-base-300 rounded-field press font-medium"
						disabled={isResetting}>
						Cancel
					</button>
					<button
						type="button"
						onClick={handleConfirm}
						className="btn btn-error btn-sm gap-1.5 rounded-field press font-medium"
						disabled={isResetting}>
						{isResetting ? (
							<span className="loading loading-spinner loading-xs" />
						) : (
							<Trash2 className="w-4 h-4" />
						)}
						Reset All Trips
					</button>
				</div>
			</div>
			<div
				className="modal-backdrop bg-black/60 backdrop-blur-xs"
				onClick={isResetting ? undefined : onClose}
			/>
		</div>
	);
};

export default ResetTripsModal;
