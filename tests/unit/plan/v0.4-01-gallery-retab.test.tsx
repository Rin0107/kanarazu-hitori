// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 2 (2026-11-30): 「届いた」のタブにいるまま、もう一度タブを押しても読み直さない。
// 新しく届いた作品は「もう一度さがす」を押すまで出なかった。タブを押せば、いつでも読み直す。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const reads = () => w.calls.filter((c) => c.startsWith("GET gallery")).length;

test("AC-1: 届いた作品がないまま「届いた」をもう一度押すと読み直し、届いていれば額に出す", async () => {
  const queued = [...w.queue];
  w.queue = [];
  const el = await render();
  expect(section(el, "届いた")?.textContent).toContain("いまは届いた作品がありません");
  const before = reads();
  w.queue = queued;
  await tab(el, "届いた");
  expect(reads()).toBeGreaterThan(before);
  expect(section(el, "届いた")?.textContent).not.toContain("いまは届いた作品がありません");
});

test("AC-2: 下のタブの「届いた」は今の画面のままでも押せて、aria-current は page のまま", async () => {
  const el = await render();
  await tab(el, "届いた");
  const cur = el.querySelector('nav[aria-label="画面"] [aria-current="page"]');
  expect(cur?.textContent).toBe("届いた");
});
