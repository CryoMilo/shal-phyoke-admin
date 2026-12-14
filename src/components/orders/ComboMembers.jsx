// A combo's dishes under its line: a bullet each, its note on the next line.
const ComboMembers = ({ members, className = "" }) =>
	members?.length > 0 && (
		<ul className={`ml-4 space-y-0.5 text-xs ${className}`}>
			{members.map((m) => (
				<li key={m.id}>
					• {m.quantity > 1 && `${m.quantity}× `}
					{m.name_burmese}
					{m.note && <span className="block pl-3 text-note">→ {m.note}</span>}
				</li>
			))}
		</ul>
	);

export default ComboMembers;
