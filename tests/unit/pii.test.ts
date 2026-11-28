import { expect, test } from "vitest";
import { findPersonalInfo } from "../../src/pii";

test("AC-4-1: 9 桁の番号 (03-1234-567) は電話番号にしない", () => {
  expect(findPersonalInfo("03-1234-567")).toBeNull();
});

test("AC-4-2: ハイフンのない郵便番号 (〒1600023) は住所", () => {
  expect(findPersonalInfo("〒1600023")).toBe("住所");
});
