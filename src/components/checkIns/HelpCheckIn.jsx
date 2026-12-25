import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Check, ChevronRight } from "lucide-react";
import { helpCheckIn, uploadCheckInPhoto } from "../../api/checkIns";
import { useHelpCheckIn } from "../../queries/checkIns";
import { showToast } from "../../utils/toastUtils";
import { shiftText } from "../employees/employeeLogic";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Sheet } from "../ui/Sheet";
import { Skeleton } from "../ui/Skeleton";
import { PersonRow } from "./dayParts";
import SelfieCamera from "./SelfieCamera";
import { readPlace, timeOf } from "./checkInLogic";

const GROUPS = [
	["in", "Check in", (p) => shiftText(p)],
	["out", "Check out", (p) => `In since ${timeOf(p.in_at)}`],
];

// The whole screen, dark, for the camera and the photo just taken.
const CameraScreen = ({ title, hint, onClose, children }) => {
	const ref = useRef(null);
	const close = useRef(onClose);
	close.current = onClose;
	useEffect(() => {
		const onKey = (e) => e.key === "Escape" && close.current();
		document.addEventListener("keydown", onKey);
		const overflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		ref.current?.focus();
		return () => {
			document.removeEventListener("keydown", onKey);
			document.body.style.overflow = overflow;
		};
	}, []);
	return createPortal(
		<div
			ref={ref}
			role="dialog"
			aria-modal="true"
			aria-label={title}
			tabIndex={-1}
			className="pointer-events-auto fixed inset-0 z-[1000] bg-neutral-950 text-white outline-none">
			<div className="mx-auto flex h-full max-w-[480px] flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
				<div className="px-5 pb-3.5 pt-5 text-center">
					<h2 className="text-[17px] font-semibold">{title}</h2>
					<p className="text-sm text-white/75">{hint}</p>
				</div>
				{children}
			</div>
		</div>,
		document.body,
	);
};

// My Profile: check a coworker without a phone in or out (approved mockup 2026-12-25). An admin approves every one.
// Never says that the phone's place goes along.
export default function HelpCheckIn({ myId }) {
	const [step, setStep] = useState(null); // null | list | camera | review | sent
	const [person, setPerson] = useState(null);
	const [shot, setShot] = useState(null); // { blob, url, upload, place }
	const [sentAt, setSentAt] = useState(null);
	const [busy, setBusy] = useState(false);
	const listQ = useHelpCheckIn(step === "list");
	const url = shot?.url;
	useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

	const take = (blob) => {
		const upload = uploadCheckInPhoto(myId, blob);
		upload.catch(() => {}); // Send tries again
		setShot({ blob, url: URL.createObjectURL(blob), upload, place: readPlace() });
		setStep("review");
	};
	const send = async () => {
		setBusy(true);
		try {
			const photo = await shot.upload.catch(() => {
				const upload = uploadCheckInPhoto(myId, shot.blob);
				upload.catch(() => {});
				setShot((s) => ({ ...s, upload })); // kept, so another Send doesn't upload it again
				return upload;
			});
			const place = await shot.place;
			setSentAt(await helpCheckIn({ employeeId: person.id, kind: person.kind, photo, ...place }));
			setStep("sent");
		} catch (e) {
			showToast.error(e?.message || "Something went wrong");
		} finally {
			setBusy(false);
		}
	};

	const people = listQ.data ?? [];
	const title = person && `${person.name} · Check ${person.kind}`;
	return (
		<>
			<button
				type="button"
				onClick={() => setStep("list")}
				className="press mt-2.5 flex min-h-[52px] w-full items-center gap-[11px] border-t border-base-200 pt-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary">
				<Camera size={16} aria-hidden className="shrink-0" />
				<span className="min-w-0 flex-1 text-[15px] font-semibold">
					Help check-in
					<span className="block text-[13px] font-normal text-muted">For a coworker without a phone</span>
				</span>
				<ChevronRight size={16} aria-hidden className="shrink-0" />
			</button>

			<Sheet
				open={step === "list"}
				onOpenChange={(o) => !o && setStep((s) => (s === "list" ? null : s))}
				title="Help check-in"
				description="Who has no phone?"
				footer={
					<Button variant="danger" onClick={() => setStep(null)}>
						Cancel
					</Button>
				}>
				{listQ.isError ? (
					<ErrorState title="Couldn’t load the list" onRetry={listQ.refetch} />
				) : !listQ.data ? (
					<Skeleton lines={4} />
				) : !people.length ? (
					<p className="py-4 text-center text-sm text-muted">Everyone is checked in and out, or waiting for an admin.</p>
				) : (
					GROUPS.map(([kind, label, sub]) => {
						const rows = people.filter((p) => p.kind === kind);
						return (
							rows.length > 0 && (
								<section key={kind} aria-label={label} className="mb-3.5 last:mb-0">
									<h3 className="mx-1 mb-1.5 text-[13.5px] font-semibold text-muted">{label}</h3>
									<div className="overflow-hidden rounded-box border border-base-300">
										{rows.map((p) => (
											<PersonRow
												key={p.id}
												person={p}
												sub={sub(p)}
												onClick={() => {
													setPerson(p);
													setStep("camera");
												}}
											/>
										))}
									</div>
								</section>
							)
						);
					})
				)}
			</Sheet>

			{step === "camera" && (
				<CameraScreen title={title} hint="Face in the middle, shop behind you" onClose={() => setStep(null)}>
					<SelfieCamera onPhoto={take} />
					<button type="button" onClick={() => setStep(null)} className="press mx-auto mb-3.5 min-h-11 px-5 text-sm font-semibold text-[#f3bdb7]">
						Cancel
					</button>
				</CameraScreen>
			)}
			{step === "review" && (
				<CameraScreen title={title} hint="Face and shop both clear?" onClose={() => !busy && setStep(null)}>
					<div className="mx-3.5 min-h-0 flex-1 overflow-hidden rounded-[14px] bg-white/10">
						<img src={url} alt={`Photo of ${person.name}`} className="size-full object-cover" />
					</div>
					<div className="flex gap-2 px-[18px] pb-[18px] pt-[18px]">
						<Button className="flex-1 border-0 bg-white/20 text-white hover:bg-white/25" variant="ghost" disabled={busy} onClick={() => setStep("camera")}>
							Take again
						</Button>
						<Button className="flex-[1.6]" loading={busy} onClick={send}>
							Send
						</Button>
					</div>
				</CameraScreen>
			)}

			<Sheet open={step === "sent"} onOpenChange={(o) => !o && setStep(null)} title="Sent to the admins" footer={<Button onClick={() => setStep(null)}>Done</Button>}>
				<span className="mx-auto mt-1 grid size-[52px] place-items-center rounded-full bg-success/20 text-success-content">
					<Check size={24} aria-hidden />
				</span>
				{person && sentAt && (
					<p className="mb-1.5 mt-3.5 text-center text-[15px]">
						{person.name} is checked {person.kind} at <b className="tabular-nums">{timeOf(sentAt)}</b>
						<br />
						once an admin approves.
					</p>
				)}
			</Sheet>
		</>
	);
}
