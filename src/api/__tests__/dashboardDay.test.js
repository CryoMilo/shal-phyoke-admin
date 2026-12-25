import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { rpc: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { getDashboardDay, getDishSales } from "../dashboard";

const answer = (data) => ({ then: (ok, bad) => Promise.resolve({ data, error: null }).then(ok, bad) });

describe("api/dashboard getDashboardDay", () => {
	it("asks for the day", async () => {
		supabase.rpc.mockReturnValue(answer({ sales: 1 }));
		expect(await getDashboardDay("2026-12-19")).toEqual({ sales: 1 });
		expect(supabase.rpc).toHaveBeenCalledWith("dashboard_day", { p_day: "2026-12-19" });
	});
});

describe("api/dashboard getDishSales", () => {
	it("adds up every dish, most sold first (combo dishes count), with extras apart, named in Burmese first", async () => {
		const row = (my, en, quantity_sold, net, kind = "item") => ({ name_burmese: my, name_english: en, quantity_sold, net, kind });
		supabase.rpc.mockReturnValue(
			answer([
				row("B0", "E0", 3, "30.00"),
				row("", "E1", 9, "90.50"),
				row("Egg", "Egg", 50, "500.00", "extra"),
				row("Bean", "Bean", 64, "640.00", "extra"),
				row("B0", "E0", 4, "0.00", "combo_member"),
			]),
		);
		expect(await getDishSales("2026-12-13", "2026-12-19")).toEqual({
			dishes: [
				{ name: "E1", quantity: 9, sales: 90.5 },
				{ name: "B0", quantity: 7, sales: 30 },
			],
			extras: [
				{ name: "Bean", quantity: 64, sales: 640 },
				{ name: "Egg", quantity: 50, sales: 500 },
			],
		});
		expect(supabase.rpc).toHaveBeenCalledWith("sales_by_item", { p_from: "2026-12-13", p_to: "2026-12-19" });
	});
});
