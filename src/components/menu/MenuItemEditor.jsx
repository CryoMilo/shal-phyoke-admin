import { useRef, useState } from "react";
import { Link, Navigate, Outlet, useBlocker, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "../../contexts/AuthContext";
import { menuSchema } from "../../validations/menuSchema";
import { useCreateMenuItem, useMenuItems, useSaveComboSteps, useSetDishStock, useUpdateMenuItem } from "../../queries/menu";
import { stepsError } from "../../utils/comboLogic";
import { showToast } from "../../utils/toastUtils";
import { removeImageByUrl } from "../../api/storage";
import { askFirst } from "../../utils/askFirst";
import { SkeletonRows } from "../ui/Skeleton";
import { MenuItemEditorContext } from "./useMenuItemEditor";
import { shouldBlock, toFormValues, toPayload } from "./menuDraft";

// One draft for a dish or combo and its own pages (quick notes, extras, details); one Save writes it.
const Editor = ({ item, itemId, combo, items }) => {
	// Fixed for the draft's life: a new combo's own pages (quick notes) drop ?kind=combo from the URL.
	const [isCombo] = useState(combo);
	const navigate = useNavigate();
	const create = useCreateMenuItem();
	const update = useUpdateMenuItem();
	const saveSteps = useSaveComboSteps();
	const setStock = useSetDishStock();
	const [saving, setSaving] = useState(false);
	const leaving = useRef(false);
	const [start] = useState(() => toFormValues(item, { combo: isCombo }));
	const form = useForm({ resolver: zodResolver(menuSchema), defaultValues: start });
	const dirty = form.formState.isDirty;

	useBlocker({
		shouldBlockFn: ({ next }) =>
			!leaving.current &&
			shouldBlock({ dirty, to: next.pathname, itemId }) &&
			askFirst({ title: "Discard changes?", message: `What you changed on this ${isCombo ? "combo" : "dish"} is not saved.`, action: "Discard" }).then((yes) => !yes),
		enableBeforeUnload: () => !leaving.current && dirty,
	});

	// Leaves without asking (after Save or Delete).
	const leave = () => {
		leaving.current = true;
		navigate({ to: "/regular-menu" });
	};

	const save = form.handleSubmit(async (values) => {
		// The schema drops fields it doesn't know, so a combo's steps and Left today come from the form itself.
		const left = form.getValues("left");
		const steps = isCombo ? form.getValues("steps") : null;
		const problem = isCombo && stepsError(steps);
		if (problem) {
			showToast.error(problem);
			return;
		}
		setSaving(true);
		try {
			const data = toPayload(values);
			if (isCombo) {
				// A combo sits in its first dish's category; POS groups combos by is_combo.
				const first = items.find((i) => i.id === steps[0].options[0].menu_item_id);
				data.category = first?.category || item?.category || "Rice";
			}
			const saved = item ? await update.mutateAsync({ id: item.id, data }) : await create.mutateAsync(data);
			if (isCombo) await saveSteps.mutateAsync({ comboId: saved.id, steps });
			// Only a changed number: sales may have lowered it while this page was open.
			if (data.requires_stock_check && left !== start.left) await setStock.mutateAsync({ id: saved.id, count: left === "" ? null : Number(left) });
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
		isCombo,
		archived: Boolean(item?.archived_at),
		title: item?.name_english || item?.name_burmese || (isCombo ? "New combo" : "New dish"),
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
	const { kind } = useSearch({ strict: false });
	const { items, archived, isPending } = useMenuItems();
	const { isStaff } = useAuth();
	const item = itemId === "new" ? null : [...items, ...archived].find((i) => i.id === itemId);

	// Staff count and switch dishes on the Menu page; editing one is the admins' (Damian, 2026-12-27).
	if (isStaff) return <Navigate to="/regular-menu" replace />;
	if (isPending) return <SkeletonRows count={5} className="mx-auto max-w-3xl rounded-box bg-base-100 px-3 shadow-card lg:max-w-none" />;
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
	const isCombo = item ? Boolean(item.is_combo) : kind === "combo";
	return <Editor key={itemId} item={item} itemId={itemId} combo={isCombo} items={items} />;
};

export default MenuItemEditor;
