// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 届いた作品がないときの案内 (評価 1: 作品がないときの案内がない)。先に出すと届きやすいことを伝え、「作品を出す」で「出す」へ移る。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const HINT = "ほかの人が作品を出すと、ここに 1 点ずつ届きます。先に自分の作品を出して待ちましょう";

test("AC-1: 届いた作品がなければ、ないことと案内と「作品を出す」「もう一度さがす」", async () => {
  w.queue = [];
  const s = section(await render(), "届いた") as HTMLElement;
  expect(s.textContent).toContain("いまは届いた作品がありません");
  expect(s.textContent).toContain(HINT);
  expect(button(s, "作品を出す")).toBeDefined();
  expect(button(s, "もう一度さがす")).toBeDefined();
});

test("AC-2: 「作品を出す」で「出す」の画面へ移り、下のタブも「出す」になる", async () => {
  w.queue = [];
  const el = await render();
  await click(button(section(el, "届いた") as HTMLElement, "作品を出す"));
  expect(section(el, "出す")).not.toBeNull();
  const current = el.querySelector('nav[aria-label="画面"] [aria-current="page"]');
  expect(current?.textContent).toBe("出す");
});

test("AC-3: 作品が届いているときは案内を出さない", async () => {
  const s = section(await render(), "届いた") as HTMLElement;
  expect(s.textContent).not.toContain(HINT);
  expect(button(s, "作品を出す")).toBeUndefined();
});
