import { describe, expect, it } from "vitest";
import { bigShares, splitBySalary } from "../mistakeLogic";

const person = (id, salary, daily_rate = null) => ({ id, salary, daily_rate });
describe("splitBySalary", () => {
	it("gives the shares the database gives", () => {
		expect(splitBySalary(500, [person("1", 15000), person("2", 12000), person("3", 9000)], 27)).toEqual({ 1: 208, 2: 167, 3: 125 });
		expect(splitBySalary(570, [person("1", 15000), person("4", null, 500)], 27)).toEqual({ 1: 300, 4: 270 });
	});
	it("always adds up", () => {
		const people = [person("a", 9000), person("b", 9000), person("c", 9000), person("d", null, 433.33)];
		for (const amount of [1, 2, 7, 100, 999]) expect(Object.values(splitBySalary(amount, people, 26)).reduce((a, b) => a + b, 0)).toBe(amount);
		expect(splitBySalary(100, people.slice(0, 3), 26)).toEqual({ a: 34, b: 33, c: 33 });
	});
	it("copes with no pay, no people and no amount", () => {
		expect(splitBySalary(100, [person("a", 0), person("b", 0)], 26)).toEqual({ a: 50, b: 50 });
		expect(splitBySalary(100, [], 26)).toEqual({});
		expect(splitBySalary(0, [person("a", 1)], 26)).toEqual({ a: 0 });
	});
});
describe("bigShares", () => {
	it("names people losing over 10% of their month", () => {
		const people = [{ ...person("a", 9000), name: "A" }, { ...person("b", null, 400), name: "B" }];
		expect(bigShares({ a: 900, b: 1041 }, people, 26)).toEqual(["B"]);
		expect(bigShares({ a: 901, b: 1040 }, people, 26)).toEqual(["A"]);
	});
});
