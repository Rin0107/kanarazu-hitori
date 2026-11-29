// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 個人情報の警告は、文章・題・URL を直したら消える (評価 1: 直したあとも残る)。もう一度出すと、また確かめる。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, setup, tab, teardown, type, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

async function form(kind: "text" | "url") {
  const el = await render();
  await tab(el, "出す");
  const s = section(el, "出す") as HTMLElement;
  await click(s.querySelector(`input[type="radio"][value="${kind}"]`));
  return s;
}
const alert = (s: Element) => s.querySelector('[role="alert"]');

test("AC-1: 文章に個人が分かることがあれば警告。文章を直すと消える", async () => {
  const s = await form("text");
  await type(s.querySelector('input[aria-label="題"]'), "冬の朝");
  await type(s.querySelector('textarea[aria-label="文章"]'), "連絡は taro@example.com へ");
  await click(button(s, "出す"));
  expect(alert(s)?.textContent).toBe("個人が分かることは書けません (メールアドレス)");
  await type(s.querySelector('textarea[aria-label="文章"]'), "窓の結露に");
  expect(alert(s)).toBeNull();
  await click(button(s, "出す"));
  expect(w.calls.some((c) => c.startsWith("POST works"))).toBe(true);
});

test("AC-2: 題を直しても消える", async () => {
  const s = await form("text");
  await type(s.querySelector('input[aria-label="題"]'), "090-1234-5678");
  await type(s.querySelector('textarea[aria-label="文章"]'), "窓の結露に");
  await click(button(s, "出す"));
  expect(alert(s)).not.toBeNull();
  await type(s.querySelector('input[aria-label="題"]'), "冬の朝");
  expect(alert(s)).toBeNull();
});

test("AC-3: URL の警告も、URL を直すと消える", async () => {
  const s = await form("url");
  await type(s.querySelector('input[aria-label="題"]'), "時計");
  await type(s.querySelector('input[aria-label="URL"]'), "http://clock.example.app/");
  await click(button(s, "出す"));
  expect(alert(s)?.textContent).toBe("URL は https:// で始まるものだけ");
  await type(s.querySelector('input[aria-label="URL"]'), "https://clock.example.app/");
  expect(alert(s)).toBeNull();
});
