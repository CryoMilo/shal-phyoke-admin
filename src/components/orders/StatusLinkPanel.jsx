import { useState } from "react";
import { Bike, Camera, Check, ImagePlus, Link2, PackageCheck, Undo2 } from "lucide-react";
import {
	useMarkReady,
	useOrderLink,
	useRemoveProof,
	useSaveProof,
	useSetOutForDelivery,
	useSetRideLink,
	useUndoStatus,
} from "../../queries/orders";
import { proofUrl } from "../../api/orders";
import { copyTextFrom } from "../../utils/clipboard";
import { showToast } from "../../utils/toastUtils";
import { Button } from "../ui/Button";

const fail = (what) => (e) => showToast.error(`${what}: ${e.message}`);

const UNDO = { ready: "Undo Ready", out_for_delivery: "Undo Out for delivery" };

// Status taps: Ready (takeaway and delivery), Out for delivery (delivery, from cooking or Ready), and Undo
// one step for a mis-tap. Cooking is the default.
export const StatusAction = ({ order }) => {
	const markReady = useMarkReady();
	const setOut = useSetOutForDelivery();
	const undo = useUndoStatus();
	const status = order.pos_order_status;
	const takeaway = order.order_type === "takeaway";
	const busy = markReady.isPending || setOut.isPending || undo.isPending;
	const run = (p) => p.catch(fail("Couldn't update the status"));
	const cls = "btn btn-outline flex-1 gap-2 border-base-300";

	const buttons = [];
	if (status === "pending")
		buttons.push(
			<button key="ready" type="button" disabled={busy} onClick={() => run(markReady.mutateAsync(order.id))} className={cls}>
				<PackageCheck className="size-4" aria-hidden />
				{takeaway ? "Ready for pickup" : "Ready"}
			</button>,
		);
	if (!takeaway && (status === "pending" || status === "ready"))
		buttons.push(
			<button key="out" type="button" disabled={busy} onClick={() => run(setOut.mutateAsync({ id: order.id }))} className={cls}>
				<Bike className="size-4" aria-hidden />
				Out for delivery
			</button>,
		);
	if (UNDO[status])
		buttons.push(
			<button key="undo" type="button" disabled={busy} onClick={() => run(undo.mutateAsync(order.id))} className="btn btn-ghost flex-1 gap-2">
				<Undo2 className="size-4" aria-hidden />
				{UNDO[status]}
			</button>,
		);
	if (!buttons.length) return null;
	return <div className="col-span-2 flex gap-2">{buttons}</div>;
};

const PhotoInput = ({ label, icon, capture, onFile, disabled }) => (
	<label className={`btn btn-sm flex-1 gap-1.5 border-0 bg-base-300/70 ${disabled ? "btn-disabled" : ""}`}>
		{icon}
		{label}
		<input
			type="file"
			accept="image/*"
			aria-label={label}
			{...(capture ? { capture } : {})}
			className="sr-only"
			disabled={disabled}
			onChange={(e) => {
				const file = e.target.files?.[0];
				e.target.value = "";
				if (file) onFile(file);
			}}
		/>
	</label>
);

const ProofPhoto = ({ order }) => {
	const save = useSaveProof();
	const remove = useRemoveProof();
	const busy = save.isPending || remove.isPending;
	const onFile = (file) => save.mutateAsync({ order, file }).catch(fail("Couldn't save the photo"));
	const title = order.delivery_provider === "bolt" ? "Proof of pickup" : "Proof of delivery";
	return (
		<div>
			<div className="mb-1.5 text-[10px] font-bold uppercase opacity-50">{title}</div>
			{order.proof_path ? (
				<div className="flex items-center gap-3">
					<a href={proofUrl(order.proof_path)} target="_blank" rel="noreferrer" className="shrink-0">
						<img src={proofUrl(order.proof_path)} alt="Proof photo" className="size-14 rounded-lg object-cover" />
					</a>
					<div className="flex flex-1 gap-2">
						<PhotoInput label="Replace" icon={<Camera className="size-4" aria-hidden />} capture="environment" onFile={onFile} disabled={busy} />
						<Button
							variant="secondary"
							size="sm"
							className="flex-1"
							aria-label="Remove photo"
							disabled={busy}
							onClick={() => remove.mutateAsync(order).catch(fail("Couldn't remove the photo"))}>
							Remove
						</Button>
					</div>
				</div>
			) : (
				<div className="flex gap-2">
					<PhotoInput label="Take photo" icon={<Camera className="size-4" aria-hidden />} capture="environment" onFile={onFile} disabled={busy} />
					<PhotoInput label="Choose photo" icon={<ImagePlus className="size-4" aria-hidden />} onFile={onFile} disabled={busy} />
				</div>
			)}
			{busy && <p className="mt-1 text-xs text-muted">Saving…</p>}
		</div>
	);
};

const RideLink = ({ order }) => {
	const [link, setLink] = useState(order.ride_link ?? "");
	const save = useSetRideLink();
	const dirty = link.trim() !== (order.ride_link ?? "");
	return (
		<div>
			<label htmlFor={`ride-${order.id}`} className="mb-1.5 block text-[10px] font-bold uppercase opacity-50">
				Grab / Bolt ride link
			</label>
			<div className="flex gap-2">
				<input
					id={`ride-${order.id}`}
					aria-label="Ride link"
					type="url"
					inputMode="url"
					placeholder="Paste the rider's share link"
					value={link}
					onChange={(e) => setLink(e.target.value)}
					className="input input-sm input-bordered min-w-0 flex-1"
				/>
				<Button
					variant="secondary"
					size="sm"
					disabled={!dirty || save.isPending}
					onClick={() => save.mutateAsync({ id: order.id, link: link.trim() }).catch(fail("Couldn't save the link"))}>
					{dirty ? "Save link" : <Check className="size-4" aria-label="Saved" />}
				</Button>
			</div>
		</div>
	);
};

// In the takeaway/delivery pop-up: the customer's status link, and for deliveries the ride link and proof photo.
export const StatusLinkPanel = ({ order }) => {
	const getLink = useOrderLink();
	const [copied, setCopied] = useState(false);
	const copy = async () => {
		try {
			await copyTextFrom(getLink.mutateAsync(order.id).then((token) => `${window.location.origin}/track/${token}`));
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch (e) {
			fail("Couldn't copy the link")(e);
		}
	};
	return (
		<div className="space-y-3 rounded-xl bg-base-200/60 p-3">
			<div className="flex items-center justify-between gap-2">
				<div className="min-w-0">
					<div className="text-sm font-semibold">Status link for the customer</div>
					<div className="text-xs text-muted">Works until 20 min after the order is done.</div>
				</div>
				<Button size="sm" className="shrink-0 gap-1.5" onClick={copy} disabled={getLink.isPending}>
					{copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
					{copied ? "Copied" : "Copy status link"}
				</Button>
			</div>
			{order.order_type === "delivery" && order.delivery_provider === "bolt" && <RideLink key={order.ride_link ?? ""} order={order} />}
			{order.order_type === "delivery" && <ProofPhoto order={order} />}
		</div>
	);
};
