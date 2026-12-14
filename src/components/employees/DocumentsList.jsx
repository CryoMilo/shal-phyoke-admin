import { lazy, Suspense, useState } from "react";
import { Plus } from "lucide-react";
import { FormPage } from "../ui/FormPage";
import { Field } from "../ui/Field";
import { DateField } from "../ui/PickerFields";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { DOC_TYPES } from "../../api/employees";
import { useUploadDocument } from "../../queries/employees";
import { DOC_LABELS, docStatus } from "./employeeLogic";
import { showToast } from "../../utils/toastUtils";

const DocumentViewer = lazy(() => import("./DocumentViewer"));

const MAX_BYTES = 10 * 1024 * 1024;

// The big document icon: PDF or JPG.
export const DocIcon = ({ doc }) => (
	<span className="flex h-[50px] w-10 shrink-0 items-center justify-center rounded-md border border-base-300 bg-base-200 text-[10px] font-bold text-muted">
		{doc.files?.[0]?.type === "pdf" ? "PDF" : "JPG"}
	</span>
);

const UploadForm = ({ open, onOpenChange, employeeId, replaces }) => {
	const [docType, setDocType] = useState(replaces?.doc_type ?? "passport");
	const [title, setTitle] = useState("");
	const [expires, setExpires] = useState("");
	const [noExpiry, setNoExpiry] = useState(false);
	const [note, setNote] = useState("");
	const [files, setFiles] = useState([]);
	const [error, setError] = useState("");
	const upload = useUploadDocument();

	const pick = (list) => {
		const all = [...list];
		const pdfs = all.filter((f) => f.type === "application/pdf");
		if (all.some((f) => f.size > MAX_BYTES)) return setError("Each file can be up to 10 MB.");
		if (pdfs.length && all.length > 1) return setError("Choose one PDF, or one or more photos.");
		setError("");
		setFiles(all);
	};

	const save = async () => {
		if (!files.length) return setError("Take a photo or choose a file.");
		if (!noExpiry && !expires) return setError("Enter the expiry date, or tick No expiry.");
		try {
			await upload.mutateAsync({
				employeeId,
				docType,
				title: title.trim() || DOC_LABELS[docType],
				expiresOn: noExpiry ? null : expires,
				note,
				files,
				replaces: replaces?.id,
			});
			onOpenChange(false);
		} catch (e) {
			showToast.error(e.message);
		}
	};

	return (
		<FormPage
			open={open}
			onOpenChange={onOpenChange}
			title={replaces ? `Upload renewed ${DOC_LABELS[replaces.doc_type].toLowerCase()}` : "Upload document"}
			description={replaces ? "The old copy moves to Older versions." : "A PDF, or photos: several photos (front and back) become one document."}
			footer={
				<>
					<Button variant="secondary" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button loading={upload.isPending} onClick={save}>
						Save document
					</Button>
				</>
			}>
			{!replaces && (
				<div className="mb-3">
					<div className="mb-1.5 text-[13px] font-medium">Type</div>
					<div className="flex flex-wrap gap-2">
						{DOC_TYPES.map((t) => (
							<button
								key={t.value}
								type="button"
								aria-pressed={docType === t.value}
								onClick={() => setDocType(t.value)}
								className={`rounded-full border px-3 py-1.5 text-[13px] ${docType === t.value ? "border-primary bg-primary font-semibold" : "border-base-300"}`}>
								{t.label}
							</button>
						))}
					</div>
				</div>
			)}
			{docType === "other" && !replaces && <Field label="Name" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Health check" />}
			<label className="mb-3 flex cursor-pointer flex-col items-center rounded-box border-2 border-dashed border-base-300 p-5 text-center text-sm text-muted">
				<span className="font-semibold text-base-content">{files.length ? `${files.length} file${files.length > 1 ? "s" : ""} chosen` : "Take a photo or choose files"}</span>
				PDF, JPG or PNG · up to 10 MB each
				<input type="file" multiple accept="application/pdf,image/*" className="sr-only" onChange={(e) => pick(e.target.files ?? [])} />
			</label>
			<DateField label="Expiry date" value={expires} disabled={noExpiry} onChange={setExpires} />
			<label className="-mt-1 mb-3 flex items-center gap-2 text-[13px]">
				<input type="checkbox" className="checkbox checkbox-sm" checked={noExpiry} onChange={(e) => setNoExpiry(e.target.checked)} />
				No expiry
			</label>
			<Field label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
			{error && <p className="text-sm text-error-content">{error}</p>}
		</FormPage>
	);
};

// A person's documents. canUpload: admins (upload, renew); staff only view.
const DocumentsList = ({ employeeId, documents, canUpload = false, emptyText = "No documents yet." }) => {
	const [viewing, setViewing] = useState(null);
	const [form, setForm] = useState(null); // { replaces? }
	const current = documents.filter((d) => !d.replaced_by).sort((a, b) => docStatus(a).rank - docStatus(b).rank);
	const olderOf = (doc) => {
		const out = [];
		let id = doc.id;
		for (;;) {
			const prev = documents.find((d) => d.replaced_by === id);
			if (!prev) return out;
			out.push(prev);
			id = prev.id;
		}
	};

	return (
		<>
			{canUpload && (
				<div className="mb-2 flex justify-end">
					<Button size="sm" onClick={() => setForm({})}>
						<Plus className="size-4" aria-hidden /> Upload
					</Button>
				</div>
			)}
			{current.length === 0 ? (
				<p className="py-4 text-sm text-muted">{emptyText}</p>
			) : (
				<ul>
					{current.map((d) => {
						const s = docStatus(d);
						const pages = d.files?.length > 1 ? ` · ${d.files.length} pages` : "";
						return (
							<li key={d.id} className="border-b border-base-300 last:border-0">
								<button type="button" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setViewing(d)}>
									<DocIcon doc={d} />
									<span className="min-w-0 flex-1">
										<span className="block font-semibold">{d.title}</span>
										<span className="block text-xs text-muted">
											{d.expires_on ? `Expires ${d.expires_on}` : "No expiry"}
											{pages}
										</span>
									</span>
									<Badge tone={s.tone}>{s.label}</Badge>
								</button>
							</li>
						);
					})}
				</ul>
			)}
			{viewing && (
				<Suspense fallback={null}>
					<DocumentViewer
						doc={viewing}
						versions={olderOf(viewing)}
						onClose={() => setViewing(null)}
						onRenew={canUpload ? (d) => (setViewing(null), setForm({ replaces: d })) : undefined}
					/>
				</Suspense>
			)}
			{form && <UploadForm open onOpenChange={(o) => !o && setForm(null)} employeeId={employeeId} replaces={form.replaces} />}
		</>
	);
};

export default DocumentsList;
