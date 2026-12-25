import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { listCustomers } from "../../api/customers";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { CustomerLine } from "./CustomerLine";
import { sameParts } from "./mergeLogic";

const digits = (s) => String(s ?? "").replace(/\D/g, "");
// "Ma Su Su" looks for "Su": the longest word, as Ma and Ko are on half the names.
const mainWord = (name) => (name ?? "").trim().split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), "");

// Who is this person? Their other name: the same phone first, then similar names; typing searches every customer.
// who: a customer, or a request that has no customer yet.
export default function CustomerPicker({ who, onPick }) {
	const [typed, setTyped] = useState("");
	const term = useDebouncedValue(typed.trim(), 300);
	const find = (search) => () => listCustomers({ search, limit: 8 });
	const phone = digits(who.phone);
	const word = mainWord(who.name);
	const byPhone = useQuery({ queryKey: ["customers", "pick-phone", phone], queryFn: find(phone), enabled: phone.length >= 8 });
	const byName = useQuery({ queryKey: ["customers", "pick-name", word], queryFn: find(word), enabled: word.length > 1 });
	const byTerm = useQuery({ queryKey: ["customers", "pick-search", term], queryFn: find(term), enabled: term.length > 0 });

	const others = (q) => (q.data ?? []).filter((c) => c.id !== who.id);
	const phoneRows = others(byPhone).filter((c) => sameParts(who, c).phone);
	const nameRows = others(byName).filter((c) => !phoneRows.some((p) => p.id === c.id));
	const group = (title, rows) =>
		rows.length > 0 && (
			<>
				<p className="mb-1 mt-4 text-[12.5px] font-semibold text-base-content/65">{title}</p>
				<div className="divide-y divide-base-200">
					{rows.map((c) => {
						const taken = !!who.messenger_psid && !!c.messenger_psid && c.messenger_psid !== who.messenger_psid;
						return (
							<CustomerLine
								key={c.id}
								c={c}
								same={sameParts(who, c)}
								note={taken ? "Has their own Messenger" : undefined}
								disabled={taken}
								onClick={() => onPick(c)}
							/>
						);
					})}
				</div>
			</>
		);
	const none = (text) => <p className="py-6 text-center text-sm text-base-content/65">{text}</p>;

	return (
		<>
			<label className="mt-1 flex h-11 items-center gap-2 rounded-field border border-base-300 bg-base-100 px-3 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/25">
				<Search className="size-4 text-muted" aria-hidden />
				<input
					autoFocus
					value={typed}
					onChange={(e) => setTyped(e.target.value)}
					placeholder="Name or phone"
					aria-label="Search customers by name or phone"
					className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
				/>
			</label>
			{term ? (
				<>
					{group("Results", others(byTerm))}
					{byTerm.isSuccess && !others(byTerm).length && none(`No customer matches “${term}”.`)}
				</>
			) : (
				<>
					{group(phoneRows.length && phoneRows.every((c) => sameParts(who, c).place) ? "Same phone and address" : "Same phone", phoneRows)}
					{group("Similar name", nameRows)}
					{!phoneRows.length && !nameRows.length && !byPhone.isLoading && !byName.isLoading && none("No likely match. Search by name or phone.")}
				</>
			)}
		</>
	);
}
