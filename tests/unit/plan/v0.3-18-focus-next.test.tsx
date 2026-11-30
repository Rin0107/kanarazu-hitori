// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 「次の作品」を押したら、新しく届いた作品の札 (.plate) に焦点を移す (画面の読み上げで、次の作品に移ったと分かる)。
// 最初に開いたときは焦点を動かさない。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, setup, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

test("AC-1: 最初に開いたときは、札に焦点がない", async () => {
  await render();
  expect(document.activeElement?.classList.contains("plate")).toBe(false);
});

test("AC-2: 「次の作品」のあとは、次の作品の札に焦点がある (tabindex=-1)", async () => {
  const s = section(await render(), "届いた") as HTMLElement;
  await click(button(s, "拍手を届ける"));
  await click(button(s, "次の作品"));
  const active = document.activeElement as HTMLElement;
  expect(active.classList.contains("plate")).toBe(true);
  expect(active.getAttribute("tabindex")).toBe("-1");
  expect(active.textContent).toBe("「冬の朝」 · しずかなカモメ");
});
