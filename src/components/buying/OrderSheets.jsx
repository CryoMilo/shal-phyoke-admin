import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { addDays } from "date-fns";
import { copyText } from "../../utils/clipboard";
import { toBangkokDateString } from "../../utils/dateUtils";
import { Button } from "../ui/Button";
import { DatePicker } from "../ui/DatePicker";
import { TimeField } from "../ui/PickerFields";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";

export const MessageSheet = ({ vendor, text, open, onClose, onSent }) => {
	const [state, setState] = useState(null);
	const copied = state === "copied";
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title={`Message to ${vendor}`}
			footer={
				<>
					<Button variant="secondary" onClick={onSent}>
						I sent it
					</Button>
					<Button
						onClick={() =>
							copyText(text).then(
								() => setState("copied"),
								() => setState("failed"),
							)
						}>
						{copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
						{copied ? "Copied" : "Copy"}
					</Button>
				</>
			}>
			<pre className="max-h-[50dvh] overflow-y-auto whitespace-pre-wrap rounded-field bg-base-200 p-4 font-sans text-base leading-[1.9]">{text}</pre>
			{state === "failed" && (
				<p role="alert" className="mt-2 text-sm text-error">
					Couldn&apos;t copy. Hold the text to copy it
				</p>
			)}
		</Sheet>
	);
};

const DAYS = [
	{ value: "today", label: "Today" },
	{ value: "tomorrow", label: "Tomorrow" },
	{ value: "other", label: "Other day" },
];

// onSave gets the arrival as Bangkok time.
export const ArrivesSheet = ({ open, onClose, onSave, busy }) => {
	const [day, setDay] = useState("tomorrow");
	const [other, setOther] = useState(null);
	const [time, setTime] = useState("10:00");
	const date = day === "other" ? other : addDays(new Date(), day === "tomorrow" ? 1 : 0);
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title="When does it arrive?"
			description="Staff see what is coming and when"
			footer={
				<Button disabled={!date} loading={busy} onClick={() => onSave(`${toBangkokDateString(date)}T${time}:00+07:00`)}>
					Save
				</Button>
			}>
			<Segmented value={day} onChange={setDay} options={DAYS} />
			{day === "other" && <DatePicker variant="field" value={other} onChange={setOther} minDate={new Date()} className="mt-4" />}
			<TimeField label="Time" value={time} onChange={setTime} className="mt-4" />
		</Sheet>
	);
};
