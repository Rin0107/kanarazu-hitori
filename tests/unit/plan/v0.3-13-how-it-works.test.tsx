// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// はじめの画面で、交換の仕組みを 3 つの手順で伝える (体験の核 1〜3 が、始める前に分かる)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { render, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
  w.routes.me = () => [401, { error: "ログインしていない" }];
});
afterEach(teardown);

test("AC-1: 「使い方」の番号つきの一覧に 3 つの手順", async () => {
  const el = await render();
  const items = [...el.querySelectorAll('ol[aria-label="使い方"] > li')].map((li) => li.textContent?.trim());
  expect(items).toEqual([
    "作品を 1 つ出す (絵・文章・URL)",
    "届いた誰かの作品を見て、絵文字を 1 つ返す",
    "あなたの作品も誰か一人に届き、何人に届いたかと絵文字の数が見える",
  ]);
});

test("AC-2: 手順は「はじめる」より上にある", async () => {
  const el = await render();
  const ol = el.querySelector('ol[aria-label="使い方"]') as Element;
  const start = [...el.querySelectorAll("button")].find((b) => b.textContent === "はじめる") as Element;
  expect(ol.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
