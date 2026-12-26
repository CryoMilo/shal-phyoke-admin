import { supabase } from "../services/supabase";
import { run } from "./client";

// The Stock Check card: { asks: counts Pillow waits for, items: shared items that ran out or are cooking }.
export const stockBoard = () => run(supabase.rpc("stock_board"));
// What is left of every counted item; api/menu withStock puts it on the dishes.
export const stockLeft = () => run(supabase.rpc("stock_left"));
// Safe to sell first: how many of its safe number each uncounted item has sold today.
export const stockSafe = () => run(supabase.rpc("stock_safe"));
