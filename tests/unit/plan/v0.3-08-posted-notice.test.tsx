// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 作品を出したら「自分の作品」へ移り、出せたことが分かる知らせを出す (評価 1: 出せたか分からない)。ほかのタブへ移ると消える。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, setup, tab, teardown, type, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const NOTICE = "出しました。誰か一人に届いて絵文字が返ると、ここに数が出ます";

async function postText(el: HTMLElement) {
  await tab(el, "出す");
  const s = section(el, "出す") as HTMLElement;
  await click(s.querySelector('input[type="radio"][value="text"]'));
  await type(s.querySelector('input[aria-label="題"]'), "冬の朝");
  await type(s.querySelector('textarea[aria-label="文章"]'), "窓の結露に");
  await click(button(s, "出す"));
}

test("AC-1: 出すと「自分の作品」へ移り、知らせ (role=status) が出る", async () => {
  const el = await render();
  await postText(el);
  expect(w.calls.some((c) => c.startsWith("POST works"))).toBe(true);
  const s = section(el, "自分の作品") as HTMLElement;
  expect(s).not.toBeNull();
  expect(s.querySelector('[role="status"]')?.textContent).toBe(NOTICE);
});

test("AC-2: ほかのタブへ移って戻ると、知らせは消えている", async () => {
  const el = await render();
  await postText(el);
  await tab(el, "届いた");
  await tab(el, "自分の作品");
  expect(el.textContent).not.toContain(NOTICE);
});

test("AC-3: 出さずに「自分の作品」を開いたときは、知らせは出ない", async () => {
  const el = await render();
  await tab(el, "自分の作品");
  expect(el.textContent).not.toContain(NOTICE);
});
