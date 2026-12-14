import DishPage from "./DishPage";
import ComboPage from "./combo/ComboPage";
import { useMenuItemEditor } from "./useMenuItemEditor";

// A menu item's main page: the combo builder for a combo, the dish page for anything else.
const ItemPage = () => (useMenuItemEditor().isCombo ? <ComboPage /> : <DishPage />);

export default ItemPage;
