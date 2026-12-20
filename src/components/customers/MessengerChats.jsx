import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useMessengerChats } from "../../queries/customers";
import { useAuth } from "../../contexts/AuthContext";
import { Button } from "../ui/Button";
import { lastOrderLabel } from "./customerFilters";

// Inside the customer sheet (never a sheet on a sheet): pick the Messenger chat that is this customer.
// A chat Pillow already made a customer for is merged in, after asking.
const MessengerChats = ({ customer, onBack, onLink, linking }) => {
	const { data: chats = [], isPending } = useMessengerChats(true);
	const [merging, setMerging] = useState(null);
	const { isAdmin } = useAuth();
	const list = chats.filter((c) => c.customer_id !== customer.id);

	return (
		<div>
			<button type="button" onClick={onBack} className="press -ml-1 mb-2 flex items-center text-[15px] text-muted">
				<ChevronLeft className="size-5" aria-hidden />
				{customer.name}
			</button>
			<p className="mb-2 text-sm text-muted">Pick the chat that is {customer.name}. Pillow then knows them and their address.</p>

			{merging ? (
				<div className="rounded-xl bg-base-200/60 p-3">
					<p className="text-sm">
						Merge {merging.customer_name} into {customer.name}? {merging.customer_name}'s orders move here and that customer is deleted.
					</p>
					<div className="mt-3 flex justify-end gap-2">
						<Button variant="ghost" size="sm" onClick={() => setMerging(null)}>
							Keep
						</Button>
						<Button size="sm" onClick={() => onLink(merging)} loading={linking}>
							Merge
						</Button>
					</div>
				</div>
			) : isPending ? (
				<div className="skeleton h-12 rounded-field" />
			) : list.length === 0 ? (
				<p className="py-6 text-center text-sm text-muted">No Messenger chats yet</p>
			) : (
				<ul className="divide-y divide-base-200">
					{list.map((c) => (
						<li key={c.psid}>
							<button
								type="button"
								disabled={linking || (c.customer_id && !isAdmin)}
								onClick={() => (c.customer_id ? setMerging(c) : onLink(c))}
								className="press flex min-h-12 w-full flex-col justify-center py-2 text-left">
								<span className="text-[15px]">{c.messenger_name || "Messenger customer"}</span>
								<span className="text-xs text-muted">
									{lastOrderLabel(c.last_at)}
									{c.customer_id && ` · saved as ${c.customer_name}, ${isAdmin ? "will merge" : "an admin can merge"}`}
								</span>
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
};

export default MessengerChats;
