import { useEffect, useState } from "react";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Segmented } from "../ui/Segmented";
import { BlankText, Label } from "./parts";

// Edit one or more texts with {blanks}: a picker when there are several (Ride booked: new / changed / removed),
// chips for the blanks, a live preview. An unknown blank keeps Save off. Reset puts back the default for the one shown.
// variants: [{ key, label, text, def, blanks }]; onSave gets { key: text } for every variant.
const TextSheet = ({ open, onClose, title, description, variants, wrong, preview, previewHint, help, onSave, saving, onTest, testing }) => {
	const [key, setKey] = useState(variants[0]?.key);
	const [drafts, setDrafts] = useState({});
	useEffect(() => {
		if (!open) return;
		setKey(variants[0]?.key);
		setDrafts(Object.fromEntries(variants.map((v) => [v.key, v.text])));
	}, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- a fresh copy each time it opens

	const v = variants.find((x) => x.key === key) ?? variants[0];
	if (!v) return null;
	const text = drafts[v.key] ?? v.text;
	const bad = (x) => wrong(x.key, drafts[x.key] ?? x.text);
	const broken = variants.some((x) => bad(x).length > 0 || !(drafts[x.key] ?? x.text).trim());
	const set = (t) => setDrafts((d) => ({ ...d, [v.key]: t }));

	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title={title}
			description={description}
			footer={
				<>
					<Button variant="ghost" onClick={() => set(v.def)} disabled={text === v.def} className="!flex-none px-3 text-muted">
						{onTest ? "Reset" : "Reset to default"}
					</Button>
					{onTest && (
						<Button variant="outline" onClick={() => onTest(v.key, text)} loading={testing} disabled={bad(v).length > 0 || !text.trim()} className="!flex-none px-3">
							Send test to Admins
						</Button>
					)}
					<Button onClick={() => onSave(drafts)} loading={saving} disabled={broken} className="flex-1">
						Save
					</Button>
				</>
			}>
			{variants.length > 1 && (
				<Segmented className="mb-1" options={variants.map((x) => ({ value: x.key, label: x.label }))} value={v.key} onChange={setKey} />
			)}
			<Label htmlFor={`text-${v.key}`}>Text</Label>
			<BlankText id={`text-${v.key}`} value={text} onChange={set} blanks={v.blanks} wrong={bad(v)} />
			<Label hint={previewHint}>Preview</Label>
			{preview(v.key, text)}
			{help && <p className="px-1 pt-1.5 text-[12.5px] leading-snug text-muted">{help}</p>}
		</Sheet>
	);
};

export default TextSheet;
