import { supabase } from "../services/supabase";
import { run } from "./client";

// The delivery pager app picks up pending jobs from this table.
export const queueDeliveryPager = (job) => run(supabase.from("delivery_pager_jobs").insert([job]));
