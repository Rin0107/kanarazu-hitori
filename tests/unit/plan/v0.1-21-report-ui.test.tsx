// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 荒らし対策 (idea.md ## 守り): 届いた作品の「その他」から通報。通報すると次の作品が届く。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const room = async () => {
  const el = await render();
  return { el, s: section(el, "届いた") as HTMLElement };
};
const menu = () => document.querySelector('[role="menu"][aria-label="作品のメニュー"]');

test("AC-1: 「その他」(⋯) で小さなメニューに「通報する」", async () => {
  const { s } = await room();
  const more = button(s, "その他");
  expect(more?.textContent?.trim()).toBe("⋯");
  await click(more);
  expect(
    [...(menu()?.querySelectorAll('[role="menuitem"]') ?? [])].map((b) => b.textContent?.trim()),
  ).toEqual(["通報する"]);
});

test("AC-2: 確かめてから通報を送り、次の作品が出る。止めれば送らない", async () => {
  const { s } = await room();
  vi.mocked(confirm).mockReturnValueOnce(false);
  await click(button(s, "その他"));
  await click(menu()?.querySelector('[role="menuitem"]'));
  expect(confirm).toHaveBeenCalledWith("この作品を通報しますか?");
  expect(w.calls.some((c) => c.startsWith("POST gallery/g1/report"))).toBe(false);
  expect(menu()).toBeNull();
  await click(button(s, "その他"));
  await click(menu()?.querySelector('[role="menuitem"]'));
  expect(w.calls).toContain("POST gallery/g1/report");
  expect(s.querySelector(".paper b")?.textContent).toBe("冬の朝");
});
