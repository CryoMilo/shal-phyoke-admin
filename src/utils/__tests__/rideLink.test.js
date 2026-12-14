import { describe, it, expect } from "vitest";
import { extractLink } from "../rideLink";

describe("extractLink", () => {
	it("takes the link out of a pasted Bolt message", () => {
		const msg = "A Bolt Send delivery is on the way: https://ride.bolt.eu/?s=i2eLUevctiwE\n\nPickup: Shal Phyoke, Bangkok\nVehicle: Honda Scoopy";
		expect(extractLink(msg)).toBe("https://ride.bolt.eu/?s=i2eLUevctiwE");
	});
	it("drops a full stop after the link", () => {
		expect(extractLink("Track: https://express.grab.com/t/1.")).toBe("https://express.grab.com/t/1");
	});
	it("leaves text without a link as typed", () => {
		expect(extractLink("https://ride.bol")).toBe("https://ride.bol");
		expect(extractLink("abc")).toBe("abc");
	});
});
