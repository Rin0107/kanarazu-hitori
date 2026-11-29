// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// サーバーの内部の言葉 (「見つからない」「形が違う」) を、画面では分かる文に直す (評価 1 のバグ)。src/messages.ts の friendly。
// 401 はログインが切れたことを伝える。ほかの文 (「題は 20 字まで」「少し待ってください」など) はそのまま。ApiError でなければ決まった文 (fallback)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { ApiError } from "../../../src/client";
import { friendly } from "../../../src/messages";
import { button, click, render, section, setup, tab, teardown, type, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const NOT_FOUND = "見つかりませんでした。消されたのかもしれません";
const BAD = "送れない形でした。中身を確かめてください";

test("AC-1: friendly は内部の言葉を分かる文に直し、ほかはそのまま", () => {
  expect(friendly(new ApiError(404, "見つからない"), "x")).toBe(NOT_FOUND);
  expect(friendly(new ApiError(400, "形が違う"), "x")).toBe(BAD);
  expect(friendly(new ApiError(401, "ログインしていない"), "x")).toBe(
    "ログインが切れました。もう一度ログインしてください",
  );
  expect(friendly(new ApiError(400, "題は 20 字まで"), "x")).toBe("題は 20 字まで");
  expect(friendly(new ApiError(429, "少し待ってください"), "x")).toBe("少し待ってください");
  expect(friendly(new TypeError("offline"), "決まった文")).toBe("決まった文");
  expect(friendly("なにか", "決まった文")).toBe("決まった文");
});

test("AC-2: 届いた作品に返して 404 なら、分かる文を出す", async () => {
  w.routes["gallery/g1/react"] = () => [404, { error: "見つからない" }];
  const s = section(await render(), "届いた") as HTMLElement;
  await click(button(s, "拍手を届ける"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe(NOT_FOUND);
});

test("AC-3: 出して 400「形が違う」なら、分かる文を出す", async () => {
  w.routes.works = (m) => (m === "POST" ? [400, { error: "形が違う" }] : [200, { works: [] }]);
  const el = await render();
  await tab(el, "出す");
  const s = section(el, "出す") as HTMLElement;
  await click(s.querySelector('input[type="radio"][value="text"]'));
  await type(s.querySelector('input[aria-label="題"]'), "冬の朝");
  await type(s.querySelector('textarea[aria-label="文章"]'), "窓の結露に");
  await click(button(s, "出す"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe(BAD);
});

test("AC-4: 自分の作品を消して 404 なら、分かる文を出し、一覧に残す", async () => {
  w.routes["works/m3"] = () => [404, { error: "見つからない" }];
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  await click(button(s.querySelector('li[data-id="m3"]') as Element, "消す"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe(NOT_FOUND);
  expect(s.querySelector('li[data-id="m3"]')).not.toBeNull();
});
