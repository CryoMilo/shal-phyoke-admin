import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, Minus, Plus, X } from "lucide-react";
import { Document, Page, pdfjs } from "react-pdf";
import { signDocumentFile } from "../../api/employees";
import { DOC_LABELS } from "./employeeLogic";

// pdf.js, not an iframe: on iPhone and iPad an iframe shows only the first page.
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

// Full-screen viewer for one document: a PDF's pages, or its photos as pages.
// onRenew: "Upload renewed copy"; versions: older copies (replaced documents), opened in place.
const DocumentViewer = ({ doc, onClose, onRenew, versions = [] }) => {
	const [current, setCurrent] = useState(doc);
	const [urls, setUrls] = useState([]);
	const [pages, setPages] = useState(1);
	const [page, setPage] = useState(1);
	const [zoom, setZoom] = useState(1);
	const [error, setError] = useState(null);
	const [width, setWidth] = useState(() => Math.min(window.innerWidth - 24, 820));

	useEffect(() => setCurrent(doc), [doc]);
	useEffect(() => {
		const r = () => setWidth(Math.min(window.innerWidth - 24, 820));
		window.addEventListener("resize", r);
		return () => window.removeEventListener("resize", r);
	}, []);
	useEffect(() => {
		let gone = false;
		setUrls([]);
		setPage(1);
		setError(null);
		Promise.all((current.files ?? []).map((f) => signDocumentFile(f.path).then((url) => ({ ...f, url }))))
			.then((u) => !gone && (setUrls(u), setPages(u[0]?.type === "pdf" ? 1 : u.length)))
			.catch(() => !gone && setError("Couldn't open the file. Check the connection."));
		return () => {
			gone = true;
		};
	}, [current]);

	const pdf = urls[0]?.type === "pdf" ? urls[0] : null;
	const btn = "btn btn-sm border-0 bg-white/15 text-white hover:bg-white/25";
	return createPortal(
		<div role="dialog" aria-modal="true" aria-label={current.title} className="fixed inset-0 z-[1100] flex flex-col bg-neutral-900/95 text-white">
			<div className="flex items-center gap-2 px-3 pt-[calc(10px+env(safe-area-inset-top))] pb-2.5">
				<div className="min-w-0 flex-1">
					<div className="truncate font-semibold">{current.title}</div>
					<div className="text-xs opacity-70">
						{DOC_LABELS[current.doc_type]}
						{current.expires_on ? ` · expires ${current.expires_on}` : " · no expiry"}
						{current.replaced_by ? " · older version" : ""}
					</div>
				</div>
				{onRenew && !current.replaced_by && (
					<button type="button" className={`${btn} max-sm:hidden`} onClick={() => onRenew(current)}>
						Upload renewed copy
					</button>
				)}
				{urls[page - 1]?.url || pdf ? (
					<a className={btn} href={(pdf ?? urls[page - 1]).url} target="_blank" rel="noreferrer" aria-label="Download">
						<Download className="size-4" aria-hidden />
					</a>
				) : null}
				<button type="button" className={btn} aria-label="Close" onClick={onClose}>
					<X className="size-4" aria-hidden />
				</button>
			</div>

			<div className="flex flex-1 min-h-0 items-start justify-center overflow-auto p-3">
				{error ? (
					<p className="mt-10 text-sm opacity-80">{error}</p>
				) : !urls.length ? (
					<span className="loading loading-spinner mt-10" />
				) : pdf ? (
					<Document file={pdf.url} onLoadSuccess={({ numPages }) => setPages(numPages)} onLoadError={() => setError("Couldn't read this PDF.")} loading={<span className="loading loading-spinner mt-10" />}>
						<Page pageNumber={page} width={width * zoom} renderTextLayer={false} renderAnnotationLayer={false} />
					</Document>
				) : (
					<img src={urls[page - 1]?.url} alt={`${current.title}, page ${page}`} style={{ width: width * zoom }} className="max-w-none rounded bg-white" />
				)}
			</div>

			<div className="flex flex-wrap items-center justify-center gap-2 px-3 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
				<button type="button" className={btn} aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
					<ChevronLeft className="size-4" aria-hidden />
				</button>
				<span className="text-sm tabular-nums">
					Page {page} of {pages}
				</span>
				<button type="button" className={btn} aria-label="Next page" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
					<ChevronRight className="size-4" aria-hidden />
				</button>
				<button type="button" className={btn} aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom((z) => z - 0.25)}>
					<Minus className="size-4" aria-hidden />
				</button>
				<button type="button" className={btn} aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((z) => z + 0.25)}>
					<Plus className="size-4" aria-hidden />
				</button>
				{onRenew && !current.replaced_by && (
					<button type="button" className={`${btn} sm:hidden`} onClick={() => onRenew(current)}>
						Upload renewed copy
					</button>
				)}
				{versions.length > 0 && (
					<select
						aria-label="Versions"
						className="select select-sm w-auto border-0 bg-white/15 text-white"
						value={current.id}
						onChange={(e) => setCurrent([doc, ...versions].find((d) => d.id === e.target.value))}>
						<option value={doc.id} className="text-black">
							Current
						</option>
						{versions.map((v) => (
							<option key={v.id} value={v.id} className="text-black">
								Older: {v.expires_on ?? v.created_at.slice(0, 10)}
							</option>
						))}
					</select>
				)}
			</div>
		</div>,
		document.body
	);
};

export default DocumentViewer;
