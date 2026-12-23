import { useEffect, useState } from "react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { homePictureUrl } from "../../api/pillow";
import { Switch } from "./parts";
import { PicturePick } from "./AppHomeSheets";

// Pillow's greeting picture (approved mockup, 2026-12-23): a promo picture on the first Messenger greeting, cropped square.
// Save and Remove stamp `at`, which the nightly clean-up counts its 7 days from.
export const GreetingSheet = ({ open, greeting, onClose, onSave, saving }) => {
	const [v, setV] = useState({ path: greeting?.path ?? null, on: greeting?.on ?? true });
	useEffect(() => {
		if (open) setV({ path: greeting?.path ?? null, on: greeting?.on ?? true });
	}, [open, greeting]);
	const save = (next) => onSave({ ...next, at: new Date().toISOString() });
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Greeting picture"
			description="On Pillow's first message in Messenger, above the menu button"
			footer={
				<>
					<Button variant="danger" onClick={greeting?.path ? () => save({ path: null, on: false }) : onClose} disabled={saving}>
						{greeting?.path ? "Remove picture" : "Cancel"}
					</Button>
					<Button loading={saving} disabled={!v.path} onClick={() => save(v)}>
						Save
					</Button>
				</>
			}>
			<p className="mb-1.5 text-[13px] font-medium">Picture · shown square</p>
			<div className="mx-auto mb-3 aspect-square w-[220px] overflow-hidden rounded-xl bg-base-200">
				{v.path && <img src={homePictureUrl(v.path)} alt="" className="size-full object-cover" />}
			</div>
			<PicturePick id="greeting-pic" has={!!v.path} max={1080} folder="greeting" hint="Square works best. Made smaller before upload" onPath={(path) => setV((x) => ({ ...x, path }))} />
			<div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-base-200/60 px-3 py-2.5">
				<span>
					<span className="block text-[15px] font-semibold">Send with the greeting</span>
					<span className="block text-[13px] text-muted">Off keeps the picture, sends the plain greeting</span>
				</span>
				<Switch label="Send with the greeting" on={v.on} onChange={(on) => setV((x) => ({ ...x, on }))} />
			</div>
			<p className="mt-3 text-[12.5px] text-muted">A replaced or removed picture is deleted after 7 days.</p>
		</Sheet>
	);
};
