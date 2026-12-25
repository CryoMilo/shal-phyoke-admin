import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { getDashboardDay, getDiscounts, getDishSales } from "../dashboard";

const answer = (data) => ({ then: (ok, bad) => Promise.resolve({ data, error: null }).then(ok, bad) });

describe("api/dashboard getDashboardDay", () => {
	it("asks for the day", async () => {
		supabase.rpc.mockReturnValue(answer({ sales: 1 }));
		expect(await getDashboardDay("2026-12-19")).toEqual({ sales: 1 });
		expect(supabase.rpc).toHaveBeenCalledWith("dashboard_day", { p_day: "2026-12-19" });
	});
});

describe("api/dashboard getDiscounts", () => {
	it("asks for the day's and the month's", async () => {
		supabase.rpc.mockReturnValue(answer({ day: {}, month: {} }));
		expect(await getDiscounts("2026-12-19")).toEqual({ day: {}, month: {} });
		expect(supabase.rpc).toHaveBeenCalledWith("dashboard_discounts", { p_day: "2026-12-19" });
	});
});

describe("api/dashboard getDishSales", () => {
	it("lists the whole menu, most sold first: extras apart, dishes inside sets counted, unsold ones at 0", async () => {
		const row = (my, en, category, quantity_sold, net, kind = "item") => ({ name_burmese: my, name_english: en, category, quantity_sold, net, kind });
		supabase.rpc.mockReturnValue(
			answer([
				row("Tea", "Tea", "Drink", 3, "30.00"),
				row("", "Set A", "Rice", 9, "90.50"),
				row("Egg", "Egg", "Extra", 50, "500.00", "extra"),
				row("Egg", "Egg", "Extra", 11, "0.00", "combo_member"),
				row("Tea", "Tea", "Drink", 4, "0.00", "combo_member"),
				row("Old", "Old", "Rice", 1, "10.00"),
			]),
		);
		const is = vi.fn(() =>
			answer([
				{ name_burmese: "Tea", name_english: "Tea", category: "Drink" },
				{ name_burmese: "Unsold", name_english: "Unsold", category: "Salad" },
				{ name_burmese: "Bean", name_english: "Bean", category: "Extra" },
			]),
		);
		supabase.from.mockReturnValue({ select: () => ({ is }) });
		expect(await getDishSales("2026-12-13", "2026-12-19")).toEqual({
			dishes: [
				{ name: "Set A", quantity: 9, inSets: 0, sales: 90.5 },
				{ name: "Tea", quantity: 7, inSets: 4, sales: 30 },
				{ name: "Old", quantity: 1, inSets: 0, sales: 10 },
				{ name: "Unsold", quantity: 0, inSets: 0, sales: 0 },
			],
			extras: [
				{ name: "Egg", quantity: 61, inSets: 11, sales: 500 },
				{ name: "Bean", quantity: 0, inSets: 0, sales: 0 },
			],
		});
		expect(supabase.rpc).toHaveBeenCalledWith("sales_by_item", { p_from: "2026-12-13", p_to: "2026-12-19" });
		expect(is).toHaveBeenCalledWith("archived_at", null);
	});
});
