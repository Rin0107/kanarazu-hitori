// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 自分の作品はいつでも消せ、消したら本当に消える (最重要の指定の「消す」)。確かめてから消す。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const mine = async () => {
  const el = await render();
  await tab(el, "自分の作品");
  return { el, s: section(el, "自分の作品") as HTMLElement };
};
const row = (s: Element, id: string) => s.querySelector(`ul[aria-label="作品"] > li[data-id="${id}"]`);

test("AC-1: 作品ごとに「消す」があり、確かめてから DELETE works/:id を送って一覧から外す", async () => {
  const { s } = await mine();
  await click(button(row(s, "m2") as Element, "消す"));
  expect(confirm).toHaveBeenCalledWith("この作品を消しますか? 届いた絵文字も消えます");
  expect(w.calls).toContain("DELETE works/m2");
  expect(row(s, "m2")).toBeNull();
  expect(row(s, "m1")).not.toBeNull();
});

test("AC-2: 止めれば消さない", async () => {
  const { s } = await mine();
  vi.mocked(confirm).mockReturnValueOnce(false);
  await click(button(row(s, "m1") as Element, "消す"));
  expect(w.calls.some((c) => c.startsWith("DELETE"))).toBe(false);
  expect(row(s, "m1")).not.toBeNull();
});

test("AC-3: 消せなかったらサーバーの文を出し、一覧に残す", async () => {
  w.routes["works/m3"] = () => [404, { error: "見つからない" }];
  const { s } = await mine();
  await click(button(row(s, "m3") as Element, "消す"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("見つからない");
  expect(row(s, "m3")).not.toBeNull();
});
