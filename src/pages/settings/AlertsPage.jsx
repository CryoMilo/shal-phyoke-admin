import { useState } from "react";
import { useSaveTelegramSettings, useSendTelegramTest, useTelegramSettings } from "../../queries/settings";
import { formatBangkokTime } from "../../utils/dateUtils";
import { BOT_NAMES, GROUPS, offGroups, render, template, textFor, unknownBlanks } from "../../../supabase/functions/telegram/templates.ts";
import { BotFace, Group, Row, SettingsPage, Stepper, Switch, Tag, TelegramPreview } from "../../components/settings/parts";
import TextSheet from "../../components/settings/TextSheet";

const SECTIONS = [
	["Latte · Bolt", "latte"],
	["Cocoa · in-house", "cocoa"],
	["Mint · money", "mint"],
	["Wobble · worries", "wobble"],
];
const WITH_BUTTON = ["ride_added", "ride_updated", "bolt_out"];
const where = (chats) => (chats.length > 1 ? "Both groups" : chats[0] === "staff" ? "Staff" : "Admins");

// Settings › Bot alerts: timings, one switch per alert, and each alert's wording.
const AlertsPage = () => {
	const { data: settings = {}, isPending } = useTelegramSettings();
	const save = useSaveTelegramSettings();
	const test = useSendTelegramTest();
	const [editing, setEditing] = useState(null); // a GROUPS entry
	const off = offGroups(settings);
	const seen = settings.seen ?? [];

	// Every change saves the whole row, so nothing is saved before it has loaded. The shared toast says what failed.
	const put = (patch) => !isPending && save.mutateAsync({ ...settings, ...patch }).catch(() => {});
	const late = settings.lateMinutes ?? 40;
	const nudge = settings.nudgeMinutes ?? 60;

	const open = (g) => {
		setEditing(g);
		if (g.isNew && !seen.includes(g.key)) put({ seen: [...seen, g.key] });
	};
	const onSave = async (drafts) => {
		const texts = { ...settings.texts };
		// Only edited wording is stored; an unedited alert follows the default.
		for (const [key, value] of Object.entries(drafts)) {
			if (value.trim() === template(key).text) delete texts[key];
			else texts[key] = value.trim();
		}
		try {
			await save.mutateAsync({ ...settings, texts });
			setEditing(null);
		} catch {
			// the shared mutation error toast already told the user
		}
	};

	const variants = (editing?.keys ?? []).map((key) => {
		const t = template(key);
		return { key, label: t.label, text: textFor(key, settings), def: t.text, blanks: t.blanks };
	});

	return (
		<SettingsPage title="Bot alerts">
			<Group title="Timings">
				<Row title="Delivery late" sub="Then a second nudge" end={<Stepper label="late time" value={late} min={10} max={nudge - 5} step={5} onChange={(v) => put({ lateMinutes: v })} />} />
				<Row title="Second nudge" end={<Stepper label="nudge time" value={nudge} min={late + 5} max={180} step={5} onChange={(v) => put({ nudgeMinutes: v })} />} />
				<Row
					title="Printer down after"
					end={<Stepper label="printer wait" value={settings.printerMinutes ?? 2} min={1} max={15} onChange={(v) => put({ printerMinutes: v })} />}
				/>
			</Group>
			{SECTIONS.map(([title, bot]) => (
				<Group key={bot} title={title}>
					{GROUPS.filter((g) => g.bot === bot).map((g) => (
						<Row
							key={g.key}
							lead={<BotFace bot={bot} />}
							title={g.label}
							sub={
								<>
									{g.isNew && !seen.includes(g.key) && <Tag isNew>New</Tag>}
									<Tag>{where(g.chats)}</Tag>
									{g.sub}
								</>
							}
							onClick={() => open(g)}
							end={
								<Switch
									label={`${g.label} alerts`}
									on={!off.includes(g.key)}
									disabled={isPending}
									onChange={(on) => put({ off: on ? off.filter((k) => k !== g.key) : [...off, g.key] })}
								/>
							}
						/>
					))}
				</Group>
			))}
			{editing && (
				<TextSheet
					open
					onClose={() => setEditing(null)}
					title={
						<span className="inline-flex items-center gap-2.5">
							<BotFace bot={editing.bot} size={40} />
							{editing.label}
						</span>
					}
					description={`${BOT_NAMES[editing.bot]} · ${where(editing.chats).toLowerCase()}`}
					variants={variants}
					wrong={(key, text) => unknownBlanks(text, template(key).blanks)}
					preview={(key, text) => (
						<TelegramPreview
							bot={editing.bot}
							text={render(text, template(key).sample)}
							button={WITH_BUTTON.includes(key) ? "Bolt link" : null}
							time={formatBangkokTime(new Date())}
						/>
					)}
					onSave={onSave}
					saving={save.isPending}
					onTest={(key, text) => test.mutate({ key, text })}
					testing={test.isPending}
				/>
			)}
		</SettingsPage>
	);
};

export default AlertsPage;
