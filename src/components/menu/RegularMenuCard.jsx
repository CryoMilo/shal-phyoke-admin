import React from "react";
import { Archive, ArchiveRestore, Edit, Trash2 } from "lucide-react";
import { isBaseItemAvailable } from "../../utils/menuAvailabilityUtils";
import { getSafeImageUrl } from "../../utils/imageUtils";
import { MENU_TAG_DISPLAY_NAMES } from "../../constants";

const RegularMenuCard = ({ menu, onEdit, onDelete, onToggleStatus, onArchive }) => {
	const isAvailable = isBaseItemAvailable(menu);
	const safeImageUrl = getSafeImageUrl(menu.image_url);
	const getCategoryBadgeColor = (category) => {
		switch (category) {
			case "Regular":
				return "badge-primary";
			case "Regular_Extras":
				return "badge-secondary";
			case "Regular_Drinks":
				return "badge-accent";
			case "Discontinued":
				return "badge-ghost opacity-60";
			default:
				return "badge-outline";
		}
	};

	const handleToggleStatus = async (e) => {
		e.stopPropagation();
		if (onToggleStatus) {
			await onToggleStatus(menu.id);
		}
	};

	return (
		<div className="card bg-base-100 shadow-md hover:shadow-xl transition-shadow">
			{/* Image */}
			<figure className="relative h-48 bg-gray-200">
				{safeImageUrl ? (
					<img
						src={safeImageUrl}
						alt={menu.name_english || menu.name_burmese}
						className="w-full h-full object-cover"
						onError={(e) => {
							e.target.style.display = "none";
							e.target.parentElement.classList.add(
								"flex",
								"items-center",
								"justify-center"
							);
							e.target.parentElement.innerHTML =
								'<span class="text-gray-400 text-sm">No Image</span>';
						}}
					/>
				) : (
					<div className="w-full h-full flex items-center justify-center">
						<span className="text-gray-400 text-sm">No Image</span>
					</div>
				)}
				{/* Status Badge Overlay */}
				<div className="absolute top-2 right-2">
					<span
						className={`badge ${
							isAvailable ? "badge-success" : "badge-error"
						}`}>
						{isAvailable ? "Available" : "Unavailable"}
					</span>
				</div>
			</figure>

			<div className="card-body p-4">
				{/* Title */}
				<h3 className="card-title text-lg">
					{menu.name_burmese}
					<span
						className={`badge badge-sm ${getCategoryBadgeColor(
							menu.category
						)}`}>
						{menu.category.replace("Regular_", "")}
					</span>
				</h3>

				{/* English/Thai Name */}
				{menu.name_english && (
					<p className="text-sm text-gray-600">{menu.name_english}</p>
				)}

				{/* Tags */}
				{Array.isArray(menu.tags) && menu.tags.length > 0 && (
					<div className="flex flex-wrap gap-1 mt-1.5">
						{menu.tags.map((tag) => (
							<span
								key={tag}
								className="badge badge-xs badge-ghost text-[10px] font-semibold opacity-80">
								{MENU_TAG_DISPLAY_NAMES[tag] || tag}
							</span>
						))}
					</div>
				)}

				{/* Price */}
				<div className="flex items-center justify-between mt-2">
					<div className="text-xl font-bold text-primary">฿{menu.price}</div>
				</div>

				{/* Actions */}
				<div className="card-actions justify-between items-center mt-4">
					{/* Toggle Status Button (an archived item is restored first) */}
					{menu.archived_at ? (
						<button className="btn btn-sm btn-success" onClick={() => onArchive(menu.id, false)} title="Restore">
							<ArchiveRestore className="w-4 h-4 mr-1" />
							Restore
						</button>
					) : (
					<button
						className={`btn btn-sm ${
							menu.is_active ? "btn-warning" : "btn-success"
						}`}
						onClick={handleToggleStatus}
						title={
							menu.is_active ? "Mark as Unavailable" : "Mark as Available"
						}>
						{menu.is_active ? "Unavailable" : "Mark Available"}
					</button>
					)}

					{/* Action Buttons */}
					<div className="flex gap-2">
						<button
							className="btn btn-sm"
							onClick={() => onEdit(menu)}
							title="Edit">
							<Edit className="w-5 h-5 mr-1" />
							Edit
						</button>
						{!menu.archived_at && onArchive && (
							<button
								className="btn btn-sm btn-ghost btn-square"
								onClick={() => onArchive(menu.id, true)}
								title="Archive (hide from the menu, keep sales history)">
								<Archive className="w-4 h-4" />
							</button>
						)}
						<button
							className="btn btn-sm btn-ghost btn-square text-red-600"
							onClick={() => onDelete(menu.id)}
							title="Delete">
							<Trash2 className="w-4 h-4" />
						</button>
					</div>
				</div>
			</div>
		</div>
	);
};

export default RegularMenuCard;
