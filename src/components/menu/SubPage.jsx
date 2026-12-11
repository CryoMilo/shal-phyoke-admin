import { Link } from "@tanstack/react-router";
import { useShellHeader } from "../shell/useShellHeader";
import { useMenuItemEditor } from "./useMenuItemEditor";
import MenuTrail from "./MenuTrail";

const done = "btn btn-primary h-12 min-h-12 px-5 text-[15px] font-semibold shadow-none";

// A dish's own page (quick notes, details, extras): back to the dish on phones, "Menu / Dish / Page" on computers.
// Its changes stay in the dish's draft; Done goes back to the dish, where Save writes them.
const SubPage = ({ title, children, showDone = true }) => {
	const { itemId, title: dish } = useMenuItemEditor();
	useShellHeader({ backTo: `/regular-menu/${itemId}`, backLabel: dish, title });
	const toDish = { to: "/regular-menu/$itemId", params: { itemId } };
	return (
		<div className="mx-auto max-w-3xl pb-24 lg:max-w-none lg:pb-4">
			<MenuTrail
				parts={[{ label: "Menu", to: "/regular-menu" }, { label: dish, ...toDish }, { label: title }]}
				actions={
					showDone && (
						<Link {...toDish} className={done}>
							Done
						</Link>
					)
				}
			/>
			{children}
			{showDone && (
				<div className="fixed inset-x-0 bottom-0 z-20 border-t border-base-300 bg-base-100 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden">
					<Link {...toDish} className={`${done} w-full`}>
						Done
					</Link>
				</div>
			)}
		</div>
	);
};

export default SubPage;
