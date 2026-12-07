import { supabase } from "../services/supabase";
import { run } from "./client";

export const getCustomer = (id) => run(supabase.from("customers").select("*").eq("id", id).maybeSingle());

export const updateBuildingInfo = (id, info) =>
	run(supabase.from("customers").update({ building_info: info, updated_at: new Date().toISOString() }).eq("id", id));
