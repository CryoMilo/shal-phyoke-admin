import { useCombineOrders, useUncombineOrder } from "../../../queries/orders";
import { shortNo } from "../../../utils/combineRules";
import { itemLines } from "../../../utils/orderLines";
import { showToast } from "../../../utils/toastUtils";
import { CombinedToast } from "./CombinedToast";

// Combine, then offer Undo (the database allows it for 5 minutes; the toast shows for 8 seconds).
export const useCombine = () => {
	const combine = useCombineOrders();
	const uncombine = useUncombineOrder();
	const run = (source, target) => {
		const count = itemLines(source).length;
		return combine.mutateAsync({ sourceId: source.id, targetId: target.id }).then(
			() =>
				showToast.success(
					({ closeToast }) => (
						<CombinedToast
							source={source}
							target={target}
							count={count}
							closeToast={closeToast}
							onUndo={() =>
								uncombine
									.mutateAsync(source.id)
									.then(() => showToast.success(`${shortNo(source)} is back on its own`))
									.catch((e) => showToast.error(`Couldn't undo: ${e.message}`))
							}
						/>
					),
					{ autoClose: 8000, closeOnClick: false }
				),
			(e) => {
				showToast.error(`Couldn't combine: ${e.message}`);
				throw e;
			}
		);
	};
	return { run, isPending: combine.isPending };
};

