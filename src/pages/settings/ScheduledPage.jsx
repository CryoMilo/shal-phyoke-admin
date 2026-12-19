import { useState } from "react";
import { Plus } from "lucide-react";
import { useCancelScheduled, useSaveScheduled, useScheduled, useSendTelegramTest } from "../../queries/settings";
import { formatBangkokTime, toBangkokDateString } from "../../utils/dateUtils";
import { GROUP_NAMES, firstLine, splitScheduled, when } from "../../utils/scheduled";
import { BOT_NAMES } from "../../../supabase/functions/telegram/templates.ts";
import { BotFace, Group, Label, Row, SettingsPage } from "../../components/settings/parts";
import { Sheet } from "../../components/ui/Sheet";
import { Button } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Segmented";
import { fieldBox } from "../../components/ui/fieldStyles";

const BOTS = ["latte", "cocoa", "mint", "wobble"];
const tomorrow = () => toBangkokDateString(new Date(Date.now() + 86_400_000));

// Settings › Scheduled messages: bot messages set for a date and time, sent once by the database.
const ScheduledPage = () => {
	const { data: rows = [], isPending } = useScheduled();
	const [form, setForm] = useState(null); // { id?, bot, chat, text, date, time }
	const { waiting, done } = splitScheduled(rows);

	const edit = (r) =>
		setForm({ id: r.id, bot: r.bot, chat: r.chat, text: r.text, date: toBangkokDateString(r.send_at), time: formatBangkokTime(r.send_at) });
	const reuse = (r) => setForm({ bot: r.bot, chat: r.chat, text: r.text, date: tomorrow(), time: formatBangkokTime(r.send_at) });

	return (
		<SettingsPage
			title="Scheduled"
			action={
				<Button variant="outline" size="sm" className="gap-1.5" onClick={() => setForm({ bot: "latte", chat: "staff", text: "", date: tomorrow(), time: "09:00" })}>
					<Plus size={15} strokeWidth={2.5} aria-hidden />
					New
				</Button>
			}>
			<Group title="Waiting" help="Times are Bangkok time. A message more than an hour late (Telegram down) is skipped, not sent late.">
				{waiting.map((r) => (
					<Row key={r.id} lead={<BotFace bot={r.bot} />} title={when(r.send_at)} sub={`${GROUP_NAMES[r.chat]} · ${firstLine(r.text)}`} onClick={() => edit(r)} />
				))}
				{!waiting.length && <p className="px-4 py-5 text-center text-[13px] text-muted">{isPending ? "Loading…" : "Nothing waiting. Tap New to add one."}</p>}
			</Group>
			{done.length > 0 && (
				<Group title="Sent" help="Last 30 days of sent messages. Tap one to send it again on a new date.">
					{done.map((r) => (
						<Row
							key={r.id}
							muted
							lead={<BotFace bot={r.bot} dim />}
							title={when(r.send_at)}
							sub={`${GROUP_NAMES[r.chat]} · ${firstLine(r.text)}`}
							onClick={() => reuse(r)}
							end={<span className="text-xs text-muted">{r.sent_at ? "Sent" : "Skipped"}</span>}
						/>
					))}
				</Group>
			)}
			<ScheduleSheet form={form} onClose={() => setForm(null)} />
		</SettingsPage>
	);
};

const ScheduleSheet = ({ form, onClose }) => {
	const [draft, setDraft] = useState(form);
	const [error, setError] = useState("");
	const save = useSaveScheduled();
	const cancel = useCancelScheduled();
	const test = useSendTelegramTest();
	// A fresh copy each time the sheet opens on a message.
	const [openedWith, setOpenedWith] = useState(form);
	if (form !== openedWith) {
		setOpenedWith(form);
		setDraft(form);
		setError("");
	}
	if (!draft) return <Sheet open={false} onOpenChange={() => {}} title="" />;
	const set = (patch) => setDraft((d) => ({ ...d, ...patch }));

	const submit = async () => {
		if (new Date(`${draft.date}T${draft.time}:00+07:00`).getTime() <= Date.now()) return setError("Pick a time after now.");
		try {
			await save.mutateAsync(draft);
			onClose();
		} catch {
			// the shared mutation error toast already told the user
		}
	};
	const remove = async () => {
		try {
			await cancel.mutateAsync(draft.id);
			onClose();
		} catch {
			// the shared mutation error toast already told the user
		}
	};
	const ready = draft.text.trim() && draft.text.length <= 4000 && draft.date && draft.time;
	const box = `${fieldBox(false)} outline-none`;

	return (
		<Sheet
			open={Boolean(form)}
			onOpenChange={(o) => !o && onClose()}
			title={draft.id ? "Edit message" : "New message"}
			footer={
				<>
					<Button variant="outline" className="!flex-none px-3" disabled={!draft.text.trim()} loading={test.isPending} onClick={() => test.mutate({ bot: draft.bot, text: draft.text })}>
						Send test to Admins
					</Button>
					<Button className="flex-1" disabled={!ready} loading={save.isPending} onClick={submit}>
						{draft.id ? "Save" : "Schedule"}
					</Button>
				</>
			}>
			<Label>From</Label>
			<div role="radiogroup" aria-label="From" className="flex gap-2.5">
				{BOTS.map((b) => (
					<button
						key={b}
						type="button"
						role="radio"
						aria-checked={draft.bot === b}
						onClick={() => set({ bot: b })}
						className={`press flex flex-1 flex-col items-center gap-1 rounded-[10px] border py-1.5 text-xs ${
							draft.bot === b ? "border-primary bg-primary/10 font-semibold" : "border-transparent text-muted"
						}`}>
						<BotFace bot={b} size={44} />
						{BOT_NAMES[b]}
					</button>
				))}
			</div>
			<Label>To</Label>
			<Segmented options={Object.entries(GROUP_NAMES).map(([value, label]) => ({ value, label }))} value={draft.chat} onChange={(chat) => set({ chat })} />
			<Label htmlFor="schedule-date" hint="Bangkok time">
				When
			</Label>
			<div className="flex gap-2">
				<input id="schedule-date" type="date" aria-label="Date" className={box} value={draft.date} min={toBangkokDateString()} onChange={(e) => set({ date: e.target.value })} />
				<input type="time" aria-label="Time" className={`${box} !w-[110px] shrink-0`} value={draft.time} onChange={(e) => set({ time: e.target.value })} />
			</div>
			{error && <p className="mt-1.5 text-[12.5px] text-error-content">{error}</p>}
			<Label htmlFor="schedule-text" hint={draft.text.length > 3500 ? `${draft.text.length} / 4000` : undefined}>
				Message
			</Label>
			<textarea
				id="schedule-text"
				rows={5}
				value={draft.text}
				onChange={(e) => set({ text: e.target.value })}
				className="min-h-[120px] w-full rounded-field border border-base-300 bg-base-100 px-3 py-2.5 text-[15px] leading-relaxed outline-none focus:border-primary focus:ring-3 focus:ring-primary/25"
			/>
			{draft.id && (
				<Button variant="danger" block className="mt-4" loading={cancel.isPending} onClick={remove}>
					Cancel message
				</Button>
			)}
		</Sheet>
	);
};

export default ScheduledPage;
