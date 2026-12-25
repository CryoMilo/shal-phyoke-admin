import { useState } from "react";
import { useMyCheckIn } from "../../queries/checkIns";
import { useMyLateness } from "../../queries/penalties";
import { staffCheckIn } from "../../api/checkIns";
import { showToast } from "../../utils/toastUtils";
import { toBangkokDateString } from "../../utils/dateUtils";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Sheet } from "../ui/Sheet";
import { Skeleton } from "../ui/Skeleton";
import { dayLabel } from "../employees/employeeLogic";
import { minutesText } from "../penalties/lateLogic";
import HelpCheckIn from "./HelpCheckIn";
import QrScanner from "./QrScanner";
import { runCheckIn, timeOf } from "./checkInLogic";

const CLOSED = { open: false, step: "scan", kind: "in", wrong: false };

// My Profile: check in and out (approved mockup 2026-12-24). Never says what was checked or why it failed.
export default function TodayCard({ myId }) {
	const q = useMyCheckIn();
	const late = useMyLateness(); // never needed to check in or out
	const [busy, setBusy] = useState(false);
	const [sheet, setSheet] = useState(CLOSED);
	const close = () => setSheet((s) => ({ ...s, open: false })); // keeps its text while it slides away
	const day = q.data;
	const note = late.data?.late_today ? `${minutesText(late.data.late_today)} late` : late.data?.extra_today ? `${minutesText(late.data.extra_today)} extra` : null;
	const waiting = day && ["in", "out"].find((k) => day[k]?.status === "waiting");
	const kind = day?.in ? "out" : "in";

	const go = async (which, code) => {
		if (busy) return;
		setBusy(true);
		try {
			const answer = await runCheckIn({ kind: which, code, call: staffCheckIn });
			if (answer === "scan") setSheet({ open: true, step: "scan", kind: which, wrong: false });
			else if (answer === "wrong_code") setSheet((s) => ({ ...s, wrong: true }));
			else {
				if (answer === "ask") setSheet({ open: true, step: "ask", kind: which, wrong: false });
				else close();
				const now = (await q.refetch()).data;
				const before = late.data?.owes ?? 0;
				const after = (await late.refetch()).data;
				const paid = which === "out" && after?.extra_today ? before - after.owes : 0;
				if (answer !== "done") return;
				if (paid > 0) showToast.success(`Checked out. ${minutesText(paid)} paid off${after.owes ? `, ${minutesText(after.owes)} to go` : ""}.`);
				else showToast.success(now?.[which] ? `Checked ${which} at ${timeOf(now[which].at)}` : `Checked ${which}`);
			}
		} catch (e) {
			close(); // the camera won't read the same QR twice, so start again from the button
			showToast.error(e?.message || "Something went wrong");
		} finally {
			setBusy(false);
		}
	};

	return (
		<section className="mb-3 rounded-box bg-base-100 p-4 shadow-card">
			<div className="flex items-center justify-between gap-2">
				<h3 className="text-[15px] font-semibold">Today</h3>
				<span className="text-sm tabular-nums text-muted">{dayLabel(toBangkokDateString())}</span>
			</div>
			{!day ? (
				q.isError ? <ErrorState title="Couldn’t load today" onRetry={q.refetch} /> : <Skeleton lines={2} />
			) : waiting ? (
				<>
					<p className="mt-2 text-[23px] font-bold leading-tight">Waiting for an admin</p>
					<p className="mt-1 text-sm tabular-nums text-muted">
						Asked to check {waiting} at {timeOf(day[waiting].at)}
					</p>
				</>
			) : (
				<>
					<p className="mt-2 text-[23px] font-bold leading-tight tabular-nums">
						{day.out ? `${day.in ? timeOf(day.in.at) : ""}–${timeOf(day.out.at)}` : day.in ? `In since ${timeOf(day.in.at)}` : "Not checked in"}
					</p>
					{day.in && note && <p className="mt-1 text-sm tabular-nums text-muted">{note}</p>}
					{!day.out && (
						<Button block className="mt-3" variant={day.in ? "secondary" : "primary"} loading={busy} onClick={() => go(kind)}>
							Check {kind}
						</Button>
					)}
				</>
			)}
			<HelpCheckIn myId={myId} />
			<Sheet
				open={sheet.open}
				onOpenChange={(o) => !o && close()}
				title={sheet.step === "scan" ? "Scan the shop QR" : "Contact an admin"}
				description={sheet.step === "scan" ? undefined : `We couldn’t check you ${sheet.kind}. An admin can approve it.`}
				footer={
					sheet.step === "scan" ? (
						<Button variant="danger" onClick={close}>
							Cancel
						</Button>
					) : (
						<Button onClick={close}>OK</Button>
					)
				}>
				{sheet.open && sheet.step === "scan" && <QrScanner onRead={(text) => !busy && void go(sheet.kind, text)} />}
				{sheet.step === "scan" && sheet.wrong && (
					<p role="alert" className="mt-3 text-center text-sm text-error-content">
						That’s not the shop’s QR.
					</p>
				)}
			</Sheet>
		</section>
	);
}
