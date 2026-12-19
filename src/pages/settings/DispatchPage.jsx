import { useState } from "react";
import { useDispatchTexts, useSaveDispatchTexts } from "../../queries/settings";
import { DISPATCH_FIELDS, dispatchBlanksWrong, dispatchInstruction, dispatchText, fillDispatch, riderMessage } from "../../utils/riderMessage";
import { Group, Preview, Row, SettingsPage } from "../../components/settings/parts";
import TextSheet from "../../components/settings/TextSheet";

const SAMPLE = { phone: "089 123 4567", building: "B" };
// The rows of the page; Headings opens both headings in one sheet.
const SECTIONS = [
	["How to find the shop", [["pickup"]]],
	["How to hand it over", [["drop_phone"], ["drop_nophone"], ["call"]]],
	["Headings", [["pickupHeading", "deliverHeading"]]],
];

// Settings › Dispatch message: what staff copy into the Bolt or Grab chat, each part editable.
const DispatchPage = () => {
	const { data: texts = {} } = useDispatchTexts();
	const save = useSaveDispatchTexts();
	const [editing, setEditing] = useState(null); // the keys of the row being edited

	const variants = (editing ?? []).map((key) => {
		const [label, , def, blanks] = DISPATCH_FIELDS[key];
		return { key, label, text: dispatchText(key, texts), def, blanks };
	});
	const first = editing && DISPATCH_FIELDS[editing[0]];

	const onSave = async (drafts) => {
		const next = { ...texts };
		// Only what differs from the default is stored, so a later change to a default still reaches unedited texts.
		for (const [key, value] of Object.entries(drafts)) {
			if (value.trim() === DISPATCH_FIELDS[key][2]) delete next[key];
			else next[key] = value.trim();
		}
		try {
			await save.mutateAsync(next);
			setEditing(null);
		} catch {
			// the shared mutation error toast already told the user
		}
	};

	return (
		<SettingsPage
			title="Dispatch message"
			help="What staff copy into the Bolt or Grab chat. Pickup directions go first, then one of the delivery lines. Staff can still edit it before copying.">
			{SECTIONS.map(([title, rows]) => (
				<Group key={title} title={title}>
					{rows.map((keys) => (
						<Row
							key={keys[0]}
							title={keys.length > 1 ? "Before pickup · before handover" : DISPATCH_FIELDS[keys[0]][0]}
							sub={keys.map((k) => dispatchText(k, texts)).join(" · ")}
							onClick={() => setEditing(keys)}
						/>
					))}
				</Group>
			))}
			<Group bare title="Whole message, as copied" help="Sample: building B, phone given, drop off.">
				<Preview tone="page">{riderMessage(dispatchInstruction("drop", SAMPLE.phone, SAMPLE.building, texts), texts)}</Preview>
			</Group>
			<TextSheet
				open={Boolean(editing)}
				onClose={() => setEditing(null)}
				title={editing?.length > 1 ? "Headings" : first?.[0]}
				description={editing?.length > 1 ? "The lines before each part of the message." : first?.[1]}
				variants={variants}
				wrong={dispatchBlanksWrong}
				preview={(key, text) => <Preview>{fillDispatch(text, SAMPLE)}</Preview>}
				previewHint={variants.some((v) => v.blanks.length) ? "building B, phone 089 123 4567" : undefined}
				help={variants.some((v) => v.blanks.length) ? "If the customer left no building, the blank and the word before it drop out." : undefined}
				onSave={onSave}
				saving={save.isPending}
			/>
		</SettingsPage>
	);
};

export default DispatchPage;
