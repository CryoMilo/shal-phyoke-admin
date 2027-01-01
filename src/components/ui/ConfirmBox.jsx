import { useEffect, useRef } from "react";
import { answer, useQuestion } from "../../utils/askFirst";
import { Button } from "./Button";

// The one confirmation box, centred on phones too. A real <dialog>, so it also opens above a sheet.
export const ConfirmBox = () => {
	const question = useQuestion((s) => s.question);
	return question && <Box key={question.title} {...question} />;
};

const Box = ({ title, message, action }) => {
	const ref = useRef(null);
	useEffect(() => {
		const box = ref.current;
		box.showModal();
		// A sheet under it closes on any tap or Esc outside itself, so it must not hear these.
		const keep = (e) => e.stopPropagation();
		const onKey = (e) => {
			if (e.key !== "Escape") return;
			e.preventDefault();
			e.stopImmediatePropagation();
			answer(false);
		};
		for (const type of ["pointerdown", "focusin"]) box.addEventListener(type, keep);
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, []);
	return (
		<dialog
			ref={ref}
			aria-labelledby="confirm-title"
			aria-describedby="confirm-message"
			onCancel={(e) => {
				e.preventDefault();
				answer(false);
			}}
			onClick={(e) => e.target === e.currentTarget && answer(false)}
			className="pointer-events-auto m-auto w-[min(400px,calc(100vw-32px))] rounded-box bg-base-100 p-0 text-base-content shadow-toast animate-fade-in backdrop:bg-black/30">
			<div className="p-6 text-center">
				<h2 id="confirm-title" className="text-[19px] font-semibold leading-normal text-balance">
					{title}
				</h2>
				<p id="confirm-message" className="mt-1.5 text-[15px] text-muted">
					{message}
				</p>
				<div className="mt-6 flex gap-2 [&>*]:flex-1 [&>*]:px-2">
					<Button variant="danger" onClick={() => answer(false)}>
						Cancel
					</Button>
					<Button onClick={() => answer(true)}>{action}</Button>
				</div>
			</div>
		</dialog>
	);
};
