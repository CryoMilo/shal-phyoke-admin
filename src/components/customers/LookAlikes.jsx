import { ChevronLeft } from "lucide-react";
import { useNotSame } from "../../queries/customers";
import { Button } from "../ui/Button";
import { CustomerLine } from "./CustomerLine";
import { whySame } from "./mergeLogic";

// Pairs that may be one person, for an admin to merge or mark as two people (approved mockup, 2026-12-25).
export default function LookAlikes({ pairs, onBack, onMerge }) {
	const notSame = useNotSame();
	return (
		<div>
			<button type="button" onClick={onBack} className="press -ml-1 mb-3 flex min-h-11 items-center gap-0.5 text-[17px] font-bold">
				<ChevronLeft className="size-5" aria-hidden />
				May be the same person
			</button>
			{pairs.length === 0 && <p className="rounded-box bg-base-100 px-4 py-12 text-center text-sm text-base-content/65 shadow-card">Nothing left to check</p>}
			<ul className="space-y-2.5">
				{pairs.map(({ a, b }) => (
					<li key={`${a.id}${b.id}`} className="rounded-box bg-base-100 p-3 shadow-card">
						<CustomerLine c={a} className="py-[7px]" />
						<CustomerLine c={b} className="py-[7px]" />
						<p className="mt-0.5 text-[12.5px] text-base-content/65">{whySame(a, b)}</p>
						<div className="mt-2 flex gap-2">
							<Button
								variant="secondary"
								className="!h-[42px] !min-h-[42px] flex-1 !px-2 !text-sm"
								disabled={notSame.isPending}
								onClick={() => notSame.mutate({ a: a.id, b: b.id })}>
								Not the same
							</Button>
							<Button className="!h-[42px] !min-h-[42px] flex-[1.6] !text-sm" onClick={() => onMerge(a, b)}>
								Merge
							</Button>
						</div>
					</li>
				))}
			</ul>
		</div>
	);
}
