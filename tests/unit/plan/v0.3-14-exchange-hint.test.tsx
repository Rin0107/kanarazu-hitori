// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 展示室で、返すことと自分の作品が届くことのつながりを伝える (届ける順番は「返した数 − 届いた数」が大きい作者が先)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, setup, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const HINT = "返すほど、あなたの作品が先に届きます";
const AFTER = "あなたの作品が、そのぶん先に届きます";

test("AC-1: 絵文字のボタンの下に、案内 (.hint) が 1 行", async () => {
  const s = section(await render(), "届いた") as HTMLElement;
  const hint = s.querySelector(".hint");
  expect(hint?.textContent).toBe(HINT);
  const bar = s.querySelector('[aria-label="絵文字で返す"]') as Element;
  expect(bar.compareDocumentPosition(hint as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("AC-2: 返したら、案内の代わりに「届けました」の下に一言", async () => {
  const s = section(await render(), "届いた") as HTMLElement;
  await click(button(s, "拍手を届ける"));
  expect(s.querySelector(".hint")).toBeNull();
  expect(s.querySelector(".sent")?.textContent).toContain(AFTER);
});
