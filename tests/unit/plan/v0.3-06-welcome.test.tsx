// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// はじめの画面と同意の画面の見出しは、アプリの名前「必ず一人に届く」。計画の goal の文は出さない (評価 1 のバグ)。
// はじめの画面は案 B「展示室」: 暗い部屋 (.room) の額 (.frame) の紙 (.paper) に、ひとことの説明を飾る。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { render, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const TAGLINE = "作ったものを、知らない誰か一人が必ず見てくれる。";

test("AC-1: はじめの画面の見出しは「必ず一人に届く」。説明は 1 文だけで、計画の文は出ない", async () => {
  w.routes.me = () => [401, { error: "ログインしていない" }];
  const el = await render();
  expect(el.querySelector("h1")?.textContent).toBe("必ず一人に届く");
  expect(el.querySelector('[data-testid="goal"]')?.textContent).toBe(TAGLINE);
  expect(el.textContent).not.toContain("kanarazu-hitori");
  expect(el.textContent).not.toContain("規約に同意してパスキーで始め");
});

test("AC-2: 説明は展示室の額の紙に飾る (.room .frame .paper)", async () => {
  w.routes.me = () => [401, { error: "ログインしていない" }];
  const el = await render();
  expect(
    el.querySelector('.room .frame .paper [data-testid="goal"], .room .frame .paper[data-testid="goal"]'),
  ).not.toBeNull();
});

test("AC-3: 同意の画面の見出しも「必ず一人に届く」", async () => {
  w.routes.profile = () => [200, { agreedVersion: 0, termsVersion: 1, nickname: "まるいクジラ" }];
  const el = await render();
  expect(el.querySelector('main[aria-label="同意"] h1')?.textContent).toBe("必ず一人に届く");
  expect(el.textContent).not.toContain("kanarazu-hitori");
});
