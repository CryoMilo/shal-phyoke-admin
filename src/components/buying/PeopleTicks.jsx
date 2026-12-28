import { Tick, listRow } from "./parts";

// Choose people. chosen: ids, in the order they were ticked.
export const PeopleTicks = ({ people, chosen, onChange }) => (
	<ul>
		{people.map((p) => {
			const on = chosen.includes(p.id);
			return (
				<li key={p.id} className={listRow}>
					<button
						type="button"
						role="checkbox"
						aria-checked={on}
						onClick={() => onChange(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])}
						className="press flex min-h-14 w-full items-center gap-3 text-left text-base font-semibold">
						<Tick on={on} />
						{p.name}
					</button>
				</li>
			);
		})}
	</ul>
);
