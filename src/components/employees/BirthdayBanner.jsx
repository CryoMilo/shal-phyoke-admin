import { initials } from "./employeeLogic";

// The mini pink banner for today's birthdays. note: a line after the names (staff side: a nudge).
export const BirthdayBanner = ({ people, note, className = "" }) => {
	if (!people?.length) return null;
	const names = people.map((p) => p.name);
	const who = names.length === 1 ? `${names[0]}'s` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}'s`;
	return (
		<div className={`mb-3 flex items-center gap-2.5 rounded-box bg-[#fce4ef] px-3.5 py-2.5 font-semibold text-[#c2185b] ${className}`}>
			<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#c2185b] text-xs text-white">{initials(people[0].name)}</span>
			<span>
				{who} birthday today{note ? <span className="font-medium opacity-85">, {note}</span> : null}
			</span>
		</div>
	);
};
