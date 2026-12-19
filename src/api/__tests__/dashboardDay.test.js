import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { rpc: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { getDashboardDay, getTopDishes } from "../dashboard";

const answer = (data) => ({ then: (ok, bad) => Promise.resolve({ data, error: null }).then(ok, bad) });

describe("api/dashboard getDashboardDay", () => {
	it("asks for the day", async () => {
		supabase.rpc.mockReturnValue(answer({ sales: 1 }));
		expect(await getDashboardDay("2026-12-19")).toEqual({ sales: 1 });
		expect(supabase.rpc).toHaveBeenCalledWith("dashboard_day", { p_day: "2026-12-19" });
	});
});

describe("api/dashboard getTopDishes", () => {
	it("keeps the top 5 dishes (combo dishes count, extras don't), named in Burmese first", async () => {
		const rows = [3, 9, 1, 7, 5, 8].map((q, i) => ({ name_burmese: i === 1 ? "" : `B${i}`, name_english: `E${i}`, quantity_sold: q, kind: "item" }));
		rows.push({ name_burmese: "Egg", name_english: "Egg", quantity_sold: 50, kind: "extra" });
		rows.push({ name_burmese: "B0", name_english: "E0", quantity_sold: 4, kind: "combo_member" });
		supabase.rpc.mockReturnValue(answer(rows));
		expect(await getTopDishes("2026-12-13", "2026-12-19")).toEqual([
			{ name: "E1", quantity: 9 },
			{ name: "B5", quantity: 8 },
			{ name: "B0", quantity: 7 },
			{ name: "B3", quantity: 7 },
			{ name: "B4", quantity: 5 },
		]);
		expect(supabase.rpc).toHaveBeenCalledWith("sales_by_item", { p_from: "2026-12-13", p_to: "2026-12-19" });
	});
});
