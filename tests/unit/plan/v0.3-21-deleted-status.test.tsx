// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 作品を消したら「消しました」と知らせる (role=status)。一覧からも合計からも外れる。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, setup, tab, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

test("AC-1: 消すと「「夕方の川」を消しました」と出て、合計が減る (8 → 5)", async () => {
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  await click(button(s.querySelector('li[data-id="m1"]') as Element, "消す"));
  expect(s.querySelector('[role="status"]')?.textContent).toBe("「夕方の川」を消しました");
  expect(s.querySelector('li[data-id="m1"]')).toBeNull();
  expect(s.querySelector('[data-testid="total"]')?.textContent).toBe("合わせて 5 人に届いた");
});

test("AC-2: やめたときは知らせを出さない", async () => {
  vi.stubGlobal(
    "confirm",
    vi.fn(() => false),
  );
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  await click(button(s.querySelector('li[data-id="m1"]') as Element, "消す"));
  expect(s.querySelector('[role="status"]')).toBeNull();
});
