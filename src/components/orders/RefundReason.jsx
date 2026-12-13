import { Camera, Check } from "lucide-react";
import { Field } from "../ui/Field";
import { PhotoInput } from "./OrderTools";

// The reason and a photo of the money (or transfer) handed back. value: { reason, photo }.
export const RefundReason = ({ value, onChange }) => (
	<div className="flex w-full flex-col gap-2">
		<Field
			label="Reason for the refund"
			size="sm"
			className="w-full"
			value={value.reason}
			onChange={(e) => onChange({ ...value, reason: e.target.value })}
			autoFocus
			maxLength={200}
		/>
		<div className="flex items-center gap-2">
			<PhotoInput
				label={value.photo ? "Retake photo" : "Take a photo"}
				icon={<Camera className="size-4" aria-hidden />}
				capture="environment"
				onFile={(photo) => onChange({ ...value, photo })}
			/>
			{value.photo && (
				<span className="inline-flex items-center gap-1 text-sm text-success">
					<Check className="size-4" aria-hidden />
					Photo added
				</span>
			)}
		</div>
	</div>
);
