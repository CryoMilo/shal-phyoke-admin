import { createContext, useContext } from "react";

// What a dish's pages share besides the form: { item, itemId, isNew, archived, title, save(), saving }.
export const MenuItemEditorContext = createContext(null);
export const useMenuItemEditor = () => useContext(MenuItemEditorContext);
