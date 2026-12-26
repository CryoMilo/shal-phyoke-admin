import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { fieldBox } from "../ui/fieldStyles";
import { Switch } from "./parts";

const iconButton = "press grid size-11 place-items-center text-muted disabled:opacity-40";

// Texts Pillow sends right after the first greeting (approved mockup, 2026-12-26). Saved as pillow.follow_ups: [{ key, text, on }].
export const FollowUpsSheet = ({ open, followUps, onClose, onSave, saving }) => {
	const [rows, setRows] = useState([]);
	useEffect(() => {
		if (open) setRows(followUps ?? []);
	}, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- a fresh copy each time it opens
	const set = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
	const move = (i, by) =>
		setRows((r) => {
			const next = [...r];
			[next[i], next[i + by]] = [next[i + by], next[i]];
			return next;
		});
	const save = () => onSave(rows.map((r) => ({ ...r, text: r.text.trim() })).filter((r) => r.text));
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="Follow-up messages"
			description="Sent after Pillow's first greeting, from top to bottom"
			footer={
				<Button className="w-full" loading={saving} onClick={save}>
					Save messages
				</Button>
			}>
			<ul className="flex flex-col gap-2">
				{rows.map((r, i) => (
					<li key={r.key} className="border-b border-base-200 pb-2 last:border-0">
						<div className="flex items-center">
							<label htmlFor={`follow-up-${r.key}`} className={`flex-1 text-[13px] font-medium ${r.on ? "" : "text-muted"}`}>
								Message {i + 1}
								{!r.on && " · off"}
							</label>
							<button type="button" aria-label={`Move message ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)} className={iconButton}>
								<ChevronUp className="size-4" aria-hidden />
							</button>
							<button type="button" aria-label={`Move message ${i + 1} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} className={iconButton}>
								<ChevronDown className="size-4" aria-hidden />
							</button>
							<button type="button" aria-label={`Remove message ${i + 1}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))} className={iconButton}>
								<Trash2 className="size-4" aria-hidden />
							</button>
							<Switch label={`Send message ${i + 1}`} on={r.on} onChange={(on) => set(i, { on })} />
						</div>
						<div className={fieldBox(false)} style={{ height: "auto", padding: 0 }}>
							{/* 2000 characters: Messenger's own limit. */}
							<textarea
								id={`follow-up-${r.key}`}
								rows={2}
								maxLength={2000}
								value={r.text}
								onChange={(e) => set(i, { text: e.target.value })}
								className={`min-h-16 w-full resize-none bg-transparent px-3 py-2 text-[15px] leading-relaxed outline-none [field-sizing:content] ${r.on ? "" : "text-muted"}`}
							/>
						</div>
					</li>
				))}
			</ul>
			<button type="button" onClick={() => setRows((r) => [...r, { key: crypto.randomUUID(), text: "", on: true }])} className="press mt-2 flex items-center gap-1.5 text-sm font-semibold">
				<Plus className="size-4" aria-hidden />
				Add a message
			</button>
		</Sheet>
	);
};
