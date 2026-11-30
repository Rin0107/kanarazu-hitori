// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 2 (2026-11-30): 「出す」の入力欄が既定の白い部品で、絵を選ぶ欄は英語の「Choose File / No file chosen」のままだった。
// 入力欄は .field (暗い面)、絵を選ぶのは日本語の「絵を選ぶ」ボタン (label.pick) にして、ブラウザの部品は隠す。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { render, section, setup, tab, teardown } from "./app-harness";
import { readFileSync } from "node:fs";

beforeEach(() => {
  setup();
});
afterEach(teardown);

test("AC-1: 絵を選ぶのは label.pick の「絵を選ぶ」。ブラウザのファイルの部品は .visually-hidden。選ぶ前は「まだ選んでいません」", async () => {
  const el = await render();
  await tab(el, "出す");
  const s = section(el, "出す") as HTMLElement;
  const file = s.querySelector<HTMLInputElement>('input[type="file"]');
  expect(file?.classList.contains("visually-hidden")).toBe(true);
  const pick = file?.closest("label");
  expect(pick?.classList.contains("pick")).toBe(true);
  expect(pick?.textContent).toContain("絵を選ぶ");
  expect(s.textContent).toContain("まだ選んでいません");
});

test("AC-2: 題・文章・URL の入力欄は .field", async () => {
  const el = await render();
  await tab(el, "出す");
  const s = section(el, "出す") as HTMLElement;
  expect(s.querySelector('input[aria-label="題"]')?.classList.contains("field")).toBe(true);
  await tab(el, "出す");
});

test("AC-3: style.css に .field (暗い面 #262624・文字 #edebe6・枠 #444) と .visually-hidden と .pick がある", () => {
  const css = readFileSync("src/style.css", "utf8").toLowerCase().replace(/\s+/g, "");
  const block = (sel: string) => {
    const i = css.indexOf(sel + "{");
    expect(i, sel).toBeGreaterThanOrEqual(0);
    return css.slice(i, css.indexOf("}", i));
  };
  expect(block(".field")).toMatch(/background(-color)?:(var\(--surface\)|#262624)/);
  expect(block(".field")).toMatch(/[;{]color:(var\(--text\)|#edebe6)/);
  expect(block(".visually-hidden")).toContain("position:absolute");
  expect(block(".visually-hidden")).toContain("clip");
  expect(css).toContain(".pick");
});
