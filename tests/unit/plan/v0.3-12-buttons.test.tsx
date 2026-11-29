// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// ボタンを案 B「展示室」の見た目にそろえる (評価 1: ブラウザの素のまま)。
// 普通のボタン: 暗い地 #262624・明るい文字 #edebe6・角丸・高さ 44px 以上 (指で押せる)。
// 主のボタン (.primary): 額の金色 #c9b48a の地に、部屋の色 #1a1a19 の文字。どちらも文字と地のコントラスト比 4.5 以上。
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const css = readFileSync("src/style.css", "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");
const rule = (sel: string) =>
  css.match(new RegExp(`(^|\\})\\s*${sel.replace(/[.]/g, "\\.")}\\s*\\{([^}]*)\\}`))?.[2] ?? "";
const prop = (body: string, name: string) =>
  body.match(new RegExp(`(^|;)\\s*${name}\\s*:\\s*([^;]+)`))?.[2]?.trim();

function lum(hex: string): number {
  const c = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const f = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r as number) + 0.7152 * f(g as number) + 0.0722 * f(b as number);
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

test("AC-1: button の規則: 地 #262624・文字 #edebe6・角丸・高さ 44px 以上。コントラスト比 4.5 以上", () => {
  const b = rule("button");
  expect(prop(b, "background")?.toLowerCase()).toBe("#262624");
  expect(prop(b, "color")?.toLowerCase()).toBe("#edebe6");
  expect(prop(b, "border-radius")).toBeTruthy();
  expect(prop(b, "min-height")).toBe("44px");
  expect(contrast("#262624", "#edebe6")).toBeGreaterThanOrEqual(4.5);
});

test("AC-2: .primary の規則: 地 #c9b48a・文字 #1a1a19。コントラスト比 4.5 以上", () => {
  const p = rule(".primary");
  expect(prop(p, "background")?.toLowerCase()).toBe("#c9b48a");
  expect(prop(p, "color")?.toLowerCase()).toBe("#1a1a19");
  expect(contrast("#c9b48a", "#1a1a19")).toBeGreaterThanOrEqual(4.5);
});

test("AC-3: 主のボタンは「はじめる」「同意してはじめる」「出す」の 3 つ", async () => {
  w.routes.me = () => [401, { error: "ログインしていない" }];
  const out = await render();
  expect(button(out, "はじめる")?.classList.contains("primary")).toBe(true);
  expect(button(out, "パスキーでログイン")?.classList.contains("primary")).toBe(false);
  teardown();

  w = setup();
  w.routes.profile = () => [200, { agreedVersion: 0, termsVersion: 1, nickname: "まるいクジラ" }];
  const agree = await render();
  expect(button(agree, "同意してはじめる")?.classList.contains("primary")).toBe(true);
  teardown();

  w = setup();
  const el = await render();
  await tab(el, "出す");
  expect(button(section(el, "出す") as HTMLElement, "出す")?.classList.contains("primary")).toBe(true);
});
