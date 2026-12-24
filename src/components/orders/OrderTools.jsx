import { useState } from "react";
import { Camera, Check, ExternalLink, ImagePlus, Link2 } from "lucide-react";
import { useOrderLink, useRemoveProof, useSaveProof, useSetRideLink } from "../../queries/orders";
import { proofUrl } from "../../api/orders";
import { copyTextFrom } from "../../utils/clipboard";
import { extractLink } from "../../utils/rideLink";
import { showToast } from "../../utils/toastUtils";
import { Button } from "../ui/Button";

// The order sheet's tools: the customer's status link, the Bolt / Grab ride link and the proof photo.
const fail = (what) => (e) => showToast.error(`${what}: ${e.message}`);

export const PhotoInput = ({ label, icon, capture, onFile, disabled }) => (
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

export const ProofPhoto = ({ order }) => {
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

// Staff paste the whole Bolt message; the box keeps only the link. The green button opens the saved one.
// The ride cost goes with it (the database requires one with a link); Telegram tells both groups.
export const BoltLink = ({ order }) => {
	const [link, setLink] = useState(order.ride_link ?? "");
	const [cost, setCost] = useState(order.ride_cost == null ? "" : String(Number(order.ride_cost)));
	const save = useSetRideLink();
	const dirty = link.trim() !== (order.ride_link ?? "") || cost.trim() !== (order.ride_cost == null ? "" : String(Number(order.ride_cost)));
	return (
		<div>
			<label htmlFor={`ride-${order.id}`} className="mb-1.5 block text-[13px] font-medium">
				Bolt / Grab link
			</label>
			<div className="flex gap-2">
				<input
					id={`ride-${order.id}`}
					type="url"
					inputMode="url"
					placeholder="Paste the Bolt or Grab message"
					value={link}
					// A one-line input drops the message's line breaks, so read the paste before it lands.
					onPaste={(e) => {
						e.preventDefault();
						setLink(extractLink(e.clipboardData.getData("text")));
					}}
					onChange={(e) => setLink(e.target.value)}
					className="input input-bordered h-11 min-w-0 flex-1 rounded-field"
				/>
				{dirty ? (
					<Button
						size="sm"
						className="h-11 min-h-11"
						disabled={save.isPending}
						onClick={() =>
							save
								.mutateAsync({ id: order.id, link: link.trim(), cost: link.trim() && cost.trim() ? Number(cost) : null })
								.catch(fail("Couldn't save the link"))
						}>
						Save
					</Button>
				) : (
					order.ride_link?.startsWith("https://") && (
						<a
							href={order.ride_link}
							target="_blank"
							rel="noreferrer"
							aria-label="Open ride link"
							className="btn h-11 min-h-11 border-0 bg-success text-success-content">
							<ExternalLink className="size-4" aria-hidden />
						</a>
					)
				)}
			</div>
			<label htmlFor={`ride-cost-${order.id}`} className="mt-3 mb-1.5 block text-[13px] font-medium">
				Ride cost
			</label>
			<label className="input input-bordered flex h-11 w-40 items-center gap-1 rounded-field">
				<span className="text-muted">฿</span>
				<input
					id={`ride-cost-${order.id}`}
					type="text"
					inputMode="decimal"
					placeholder="79"
					value={cost}
					onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ""))}
					className="min-w-0 flex-1"
				/>
			</label>
		</div>
	);
};

// Customers get links to their own site, never the admin panel's address.
const CUSTOMER_SITE = import.meta.env.DEV ? window.location.origin : "https://shal-phyoke-customer-portal.netlify.app";

// Copies /track/<token> for the customer. Safari needs the copy started inside the tap (copyTextFrom).
export const CopyLinkButton = ({ order }) => {
	const getLink = useOrderLink();
	const [copied, setCopied] = useState(false);
	const copy = async () => {
		try {
			await copyTextFrom(getLink.mutateAsync(order.id).then((token) => `${CUSTOMER_SITE}/track/${token}`));
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch (e) {
			fail("Couldn't copy the link")(e);
		}
	};
	return (
		<Button variant="secondary" size="sm" className="gap-1.5" aria-label="Copy status link" onClick={copy} disabled={getLink.isPending}>
			{copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
			{copied ? "Copied" : "Link"}
		</Button>
	);
};
