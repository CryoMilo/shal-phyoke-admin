import { useRef, useState } from "react";
import { Link, Outlet, useBlocker, useNavigate, useParams } from "@tanstack/react-router";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { menuSchema } from "../../validations/menuSchema";
import { useCreateMenuItem, useMenuItems, useUpdateMenuItem } from "../../queries/menu";
import { removeImageByUrl } from "../../api/storage";
import { SkeletonRows } from "../ui/Skeleton";
import { MenuItemEditorContext } from "./useMenuItemEditor";
import { shouldBlock, toFormValues, toPayload } from "./menuDraft";

// One draft for a dish and its own pages (quick notes, extras, details); one Save writes it.
const Editor = ({ item, itemId }) => {
	const navigate = useNavigate();
	const create = useCreateMenuItem();
	const update = useUpdateMenuItem();
	const [saving, setSaving] = useState(false);
	const leaving = useRef(false);
	const form = useForm({ resolver: zodResolver(menuSchema), defaultValues: toFormValues(item) });
	const dirty = form.formState.isDirty;

	useBlocker({
		shouldBlockFn: ({ next }) =>
			!leaving.current && shouldBlock({ dirty, to: next.pathname, itemId }) && !window.confirm("Discard changes?"),
		enableBeforeUnload: () => !leaving.current && dirty,
	});

	// Leaves without asking (after Save or Delete).
	const leave = () => {
		leaving.current = true;
		navigate({ to: "/regular-menu" });
	};

	const save = form.handleSubmit(async (values) => {
		setSaving(true);
		try {
			const data = toPayload(values);
			if (item) await update.mutateAsync({ id: item.id, data });
			else await create.mutateAsync(data);
		} catch {
			setSaving(false);
			return; // the shared handler has shown the error; keep the page and the old photo
		}
		// The old photo goes only once the dish no longer points at it.
		if (item?.image_url && item.image_url !== values.image_url) {
			removeImageByUrl("menu_items", item.image_url).catch((e) => console.error("Old photo not removed:", e));
		}
		setSaving(false);
		leave();
	});

	const ctx = {
		item,
		itemId,
		isNew: !item,
		archived: Boolean(item?.archived_at),
		title: item?.name_english || item?.name_burmese || "New dish",
		save,
		saving,
		leave,
	};

	return (
		<FormProvider {...form}>
			<MenuItemEditorContext.Provider value={ctx}>
				<Outlet />
			</MenuItemEditorContext.Provider>
		</FormProvider>
	);
};

const MenuItemEditor = () => {
	const { itemId } = useParams({ strict: false });
	const { items, archived, isPending } = useMenuItems();
	const item = itemId === "new" ? null : [...items, ...archived].find((i) => i.id === itemId);

	if (isPending) return <SkeletonRows count={5} className="mx-auto max-w-3xl rounded-box bg-base-100 px-3 shadow-card" />;
	if (item === undefined) {
		return (
			<div className="py-10 text-center">
				<p className="font-semibold">This item isn't on the menu</p>
				<p className="mt-1 text-sm text-muted">It may have been deleted on another phone.</p>
				<Link to="/regular-menu" className="btn btn-sm mt-4 border-0 bg-base-300/70">
					Back to Menu
				</Link>
			</div>
		);
	}
	return <Editor key={itemId} item={item} itemId={itemId} />;
};

export default MenuItemEditor;
