// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 使っている途中でログインが切れたら (どの画面でも 401)、はじめの画面に戻り、理由を出す。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const EXPIRED = "ログインが切れました。もう一度ログインしてください";
const expired = (): [number, unknown] => [401, { error: "ログインしていない" }];

test("AC-1: 届いた作品を読むときに 401 なら、はじめの画面に戻って理由を出す", async () => {
  w.routes.gallery = expired;
  const el = await render();
  expect(section(el, "届いた")).toBeNull();
  expect(button(el, "はじめる")).toBeDefined();
  expect(el.querySelector('[role="alert"]')?.textContent).toBe(EXPIRED);
});

test("AC-2: 絵文字を返すときに 401 でも戻る", async () => {
  w.routes["gallery/g1/react"] = expired;
  const el = await render();
  await click(button(section(el, "届いた") as HTMLElement, "拍手を届ける"));
  expect(button(el, "はじめる")).toBeDefined();
});

test("AC-3: 自分の作品を読むときに 401 でも戻る", async () => {
  const el = await render();
  w.routes.works = expired;
  await tab(el, "自分の作品");
  expect(section(el, "自分の作品")).toBeNull();
  expect(button(el, "はじめる")).toBeDefined();
  expect(el.querySelector('[role="alert"]')?.textContent).toBe(EXPIRED);
});

test("AC-4: ログアウトで戻ったときは理由を出さない", async () => {
  const el = await render();
  await tab(el, "自分の作品");
  await click(button(section(el, "自分の作品") as HTMLElement, "ログアウト"));
  expect(button(el, "はじめる")).toBeDefined();
  expect(el.querySelector('[role="alert"]')).toBeNull();
});
