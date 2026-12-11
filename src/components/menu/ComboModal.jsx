import { useMemo, useState } from "react";
import { X, Search, Check } from "lucide-react";
import {
	useMenuItems,
	useCreateMenuItem,
	useUpdateMenuItem,
	useSaveComboMembers,
	useArchiveMenuItem,
	useDeleteMenuItem,
} from "../../queries/menu";
import { useQuickNotes, activeNotes as pickActive } from "../../queries/quickNotes";
import { showToast } from "../../utils/toastUtils";
import { Button } from "../ui/Button";

// The combo pop-up, moved from the old Combos page. Combo creation gets its own redesign later.
const ComboModal = ({ combo, onClose }) => {
	const editingItem = combo;
	const { items } = useMenuItems();
	const regularMenuItems = useMemo(() => items.filter((i) => !i.is_combo && i.is_regular && i.is_active), [items]);
	const createMenuItem = useCreateMenuItem();
	const updateMenuItem = useUpdateMenuItem();
	const saveComboMembers = useSaveComboMembers();
	const archiveMenuItem = useArchiveMenuItem();
	const deleteMenuItem = useDeleteMenuItem();
	const [confirmDelete, setConfirmDelete] = useState(false);
	const archived = Boolean(combo?.archived_at);

	const onSave = async (payload, members) => {
		try {
			const saved = editingItem
				? await updateMenuItem.mutateAsync({ id: editingItem.id, data: payload })
				: await createMenuItem.mutateAsync(payload);
			await saveComboMembers.mutateAsync({ comboId: saved.id, members });
		} catch {
			return; // the shared handler has shown the error; keep the form open
		}
		showToast.success(editingItem ? "Combo updated" : "Combo created");
		onClose();
	};

	// Archive and Restore act at once; Restore brings the combo back sold out.
	const setArchived = async (archive) => {
		try {
			await archiveMenuItem.mutateAsync({ id: combo.id, archive });
		} catch {
			return;
		}
		showToast.success(archive ? "Combo archived" : "Combo restored, sold out for now");
		onClose();
	};

	const remove = async () => {
		try {
			await deleteMenuItem.mutateAsync(combo.id);
		} catch {
			return;
		}
		showToast.success("Combo deleted");
		onClose();
	};

	const { notes } = useQuickNotes();
	const activeNotes = useMemo(() => pickActive(notes), [notes]);
	const [nameBurmese, setNameBurmese] = useState(
		editingItem?.name_burmese || ""
	);
	const [nameEnglish, setNameEnglish] = useState(
		editingItem?.name_english || ""
	);
	const [price, setPrice] = useState(editingItem?.price || "");
	const [isActive, setIsActive] = useState(editingItem?.is_active ?? true);
	const [members, setMembers] = useState(editingItem?.combo_members || []);
	const [quickNoteIds, setQuickNoteIds] = useState(
		editingItem?.quick_note_ids || []
	);
	const [searchQuery, setSearchQuery] = useState("");
	const [saving, setSaving] = useState(false);

	const filteredRegularItems = useMemo(() => {
		return regularMenuItems.filter(
			(item) =>
				item.name_burmese.toLowerCase().includes(searchQuery.toLowerCase()) ||
				(item.name_english &&
					item.name_english.toLowerCase().includes(searchQuery.toLowerCase()))
		);
	}, [regularMenuItems, searchQuery]);

	const totalItemsPrice = useMemo(() => {
		return members.reduce((sum, m) => {
			const item = regularMenuItems.find((i) => i.id === m.menu_item_id);
			return sum + (item?.price || 0);
		}, 0);
	}, [members, regularMenuItems]);

	const toggleMember = (item) => {
		if (members.find((m) => m.menu_item_id === item.id)) {
			setMembers(members.filter((m) => m.menu_item_id !== item.id));
		} else {
			setMembers([
				...members,
				{ menu_item_id: item.id, name_burmese: item.name_burmese },
			]);
		}
	};

	const handleSave = async () => {
		setSaving(true);
		// A combo sits in its first item's category; the order screen groups combos by is_combo.
		const firstMember = regularMenuItems.find((i) => i.id === members[0]?.menu_item_id);
		const payload = {
			name_burmese: nameBurmese.trim(),
			name_english: nameEnglish.trim() || "",
			price: parseFloat(price) || 0,
			category: firstMember?.category || editingItem?.category || "Rice",
			is_regular: true,
			is_active: isActive,
			is_combo: true,
			quick_note_ids: quickNoteIds,
			description: "",
			image_url: "",
			sensitive_ingredients: [],
			is_vegan: false,
			name_thai: "",
		};

		await onSave(payload, members);
		setSaving(false);
	};

	return (
		<div className="modal modal-open">
			<div className="modal-box max-w-3xl">
				<div className="flex justify-between items-center mb-6">
					<h3 className="font-bold text-xl">
						{editingItem ? "Edit Combo" : "New Combo"}
					</h3>
					<button className="btn btn-sm btn-circle btn-ghost" onClick={onClose}>
						<X className="w-5 h-5" />
					</button>
				</div>

				<div className="space-y-6">
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<div className="form-control">
							<label className="label">
								<span className="label-text font-medium">Combo Name (Burmese) *</span>
							</label>
							<input
								type="text"
								value={nameBurmese}
								onChange={(e) => setNameBurmese(e.target.value)}
								className="input input-bordered"
								placeholder="e.g. ထမင်းနှင့် ကြက်သားကြော်"
							/>
						</div>
						<div className="form-control">
							<label className="label">
								<span className="label-text font-medium">Combo Name (English)</span>
							</label>
							<input
								type="text"
								value={nameEnglish}
								onChange={(e) => setNameEnglish(e.target.value)}
								className="input input-bordered"
								placeholder="e.g. Rice and Fried Chicken"
							/>
						</div>
					</div>

					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<div className="form-control">
							<label className="label">
								<span className="label-text font-medium">Price (฿) *</span>
							</label>
							<input
								type="number"
								step="0.01"
								min="0"
								value={price}
								onChange={(e) => setPrice(e.target.value)}
								className="input input-bordered"
								placeholder="0.00"
							/>
						</div>
						<div className="form-control">
							<label className="label cursor-pointer justify-start gap-3 mt-8">
								<input
									type="checkbox"
									checked={isActive}
									onChange={(e) => setIsActive(e.target.checked)}
									className="checkbox checkbox-primary"
								/>
								<span className="label-text font-medium">Active</span>
							</label>
						</div>
					</div>

					{/* Quick Note Assignment */}
					<div className="border-t border-base-300 pt-4">
						<label className="label pt-0">
							<span className="label-text font-bold text-sm">
								Quick Note Assignment
							</span>
						</label>
						<div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-2">
							{activeNotes.length > 0 ? (
								activeNotes.map((note) => (
									<label
										key={note.id}
										className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors hover:bg-base-200 ${
											quickNoteIds.includes(note.id)
												? "border-primary bg-primary/5"
												: "border-base-300 bg-base-100"
										}`}>
										<input
											type="checkbox"
											className="checkbox checkbox-xs checkbox-primary"
											checked={quickNoteIds.includes(note.id)}
											onChange={() => {
												const newValue = quickNoteIds.includes(note.id)
													? quickNoteIds.filter((id) => id !== note.id)
													: [...quickNoteIds, note.id];
												setQuickNoteIds(newValue);
											}}
										/>
										<div className="flex flex-col min-w-0">
											<span className="text-xs font-bold truncate">
												{note.label}
											</span>
											<span className="text-[8px] opacity-60 truncate">
												{note.type === "radio"
													? "Single Choice"
													: "Multi-select"}
											</span>
										</div>
									</label>
								))
							) : (
								<p className="col-span-full text-xs text-center opacity-50 py-4 italic">
									No active note templates found.
								</p>
							)}
						</div>
					</div>

					<div className="border-t border-base-300 pt-4">
						<div className="flex justify-between items-end mb-4">
							<h4 className="font-semibold">Select Combo Items</h4>
							<div className="relative w-64">
								<Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
								<input
									type="text"
									value={searchQuery}
									onChange={(e) => setSearchQuery(e.target.value)}
									className="input input-bordered input-sm w-full pl-9"
									placeholder="Filter items..."
								/>
							</div>
						</div>

						<div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[300px] overflow-y-auto p-1 bg-base-200 rounded-lg">
							{filteredRegularItems.map((item) => {
								const isSelected = members.some((m) => m.menu_item_id === item.id);
								return (
									<button
										key={item.id}
										onClick={() => toggleMember(item)}
										className={`p-3 rounded-lg border text-left transition-all ${
											isSelected
												? "bg-primary/10 border-primary ring-1 ring-primary"
												: "bg-base-100 border-base-300 hover:border-primary/50"
										}`}>
										<div className="flex justify-between items-start mb-1">
											<span className="text-xs font-bold truncate flex-1">
												{item.name_burmese}
											</span>
											{isSelected && (
												<Check className="w-3 h-3 text-primary shrink-0 ml-1" />
											)}
										</div>
										<div className="flex justify-between items-center">
											<span className="text-[10px] text-muted uppercase">
												{item.category}
											</span>
											<span className="text-[10px] font-medium">฿{item.price}</span>
										</div>
									</button>
								);
							})}
						</div>

						{members.length > 0 && (
							<div className="mt-4 p-3 bg-primary/5 rounded-lg border border-primary/10">
								<p className="text-xs font-medium text-primary">
									Selected: {members.map((m) => m.name_burmese).join(", ")}
								</p>
								<p className="text-xs font-medium text-muted mt-1">
									Item total: ฿{totalItemsPrice.toFixed(2)} (Saving: ฿
									{(totalItemsPrice - parseFloat(price || 0)).toFixed(2)})
								</p>
							</div>
						)}
					</div>
				</div>

				<div className="modal-action flex-wrap items-center">
					{combo && (
						<div className="mr-auto flex items-center gap-2">
							{confirmDelete ? (
								<>
									<span className="text-sm text-muted">Delete for good?</span>
									<Button variant="danger" size="sm" onClick={remove} loading={deleteMenuItem.isPending}>
										Confirm delete
									</Button>
									<Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
										Keep
									</Button>
								</>
							) : (
								<>
									<Button variant="ghost" size="sm" onClick={() => setArchived(!archived)} loading={archiveMenuItem.isPending}>
										{archived ? "Restore" : "Archive"}
									</Button>
									<Button variant="ghost" size="sm" className="text-error" onClick={() => setConfirmDelete(true)}>
										Delete
									</Button>
								</>
							)}
						</div>
					)}
					<button className="btn btn-ghost" onClick={onClose} disabled={saving}>
						Cancel
					</button>
					<button
						className="btn btn-primary min-w-[100px]"
						disabled={saving || archived || !nameBurmese || !price || members.length === 0}
						onClick={handleSave}>
						{saving ? (
							<span className="loading loading-spinner loading-sm"></span>
						) : editingItem ? (
							"Update Combo"
						) : (
							"Create Combo"
						)}
					</button>
				</div>
			</div>
			<div className="modal-backdrop bg-black/50" onClick={onClose} />
		</div>
	);
};

export default ComboModal;
