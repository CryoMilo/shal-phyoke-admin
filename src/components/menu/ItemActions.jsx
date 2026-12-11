import { useState } from "react";
import { useArchiveMenuItem, useDeleteMenuItem } from "../../queries/menu";
import { showToast } from "../../utils/toastUtils";
import { Button } from "../ui/Button";
import { useMenuItemEditor } from "./useMenuItemEditor";

// Archive / Restore and Delete for a saved dish or combo. Archive and Restore act at once (unsaved
// edits stay unsaved); Restore brings it back sold out.
const ItemActions = () => {
	const { item, isNew, archived, leave } = useMenuItemEditor();
	const archiveItem = useArchiveMenuItem();
	const deleteItem = useDeleteMenuItem();
	const [confirmDelete, setConfirmDelete] = useState(false);
	if (isNew) return null;

	const setArchived = async (archive) => {
		try {
			await archiveItem.mutateAsync({ id: item.id, archive });
		} catch {
			return;
		}
		showToast.success(archive ? "Archived" : "Restored, sold out for now");
	};
	const remove = async () => {
		try {
			await deleteItem.mutateAsync(item.id);
		} catch {
			return;
		}
		showToast.success("Deleted");
		leave();
	};

	return (
		<div className="mt-4 flex flex-wrap items-center gap-2">
			{confirmDelete ? (
				<>
					<span className="text-sm text-muted">Delete for good? Old orders keep their lines.</span>
					<Button variant="danger" size="sm" onClick={remove} loading={deleteItem.isPending}>
						Confirm delete
					</Button>
					<Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
						Keep
					</Button>
				</>
			) : (
				<>
					<Button variant="secondary" size="sm" onClick={() => setArchived(!archived)} loading={archiveItem.isPending}>
						{archived ? "Restore" : "Archive"}
					</Button>
					<Button variant="ghost" size="sm" className="text-error" onClick={() => setConfirmDelete(true)}>
						Delete
					</Button>
				</>
			)}
		</div>
	);
};

export default ItemActions;
