// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 「出す」で、題と文章の残りの字数が分かる (題 20 字・文章 400 字。サロゲートペアも 1 字)。URL の欄には https:// の見本。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { click, render, section, setup, tab, teardown, type } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

async function form() {
  const el = await render();
  await tab(el, "出す");
  return section(el, "出す") as HTMLElement;
}
const count = (s: Element, id: string) => s.querySelector(`[data-testid="${id}"]`)?.textContent;

test("AC-1: 題の字数は「N/20」。入れるたびに変わる", async () => {
  const s = await form();
  expect(count(s, "title-count")).toBe("0/20");
  await type(s.querySelector('input[aria-label="題"]'), "冬の朝🌱");
  expect(count(s, "title-count")).toBe("4/20");
});

test("AC-2: 文章の字数は「N/400」。文章を選んだときだけ出る", async () => {
  const s = await form();
  expect(count(s, "text-count")).toBeUndefined();
  await click(s.querySelector('input[type="radio"][value="text"]'));
  expect(count(s, "text-count")).toBe("0/400");
  await type(s.querySelector('textarea[aria-label="文章"]'), "窓の結露に\n猫");
  expect(count(s, "text-count")).toBe("7/400");
});

test("AC-3: 字数は入力欄と aria-describedby でつながる。URL の欄の見本は https://", async () => {
  const s = await form();
  const title = s.querySelector('input[aria-label="題"]') as HTMLElement;
  const id = title.getAttribute("aria-describedby") as string;
  expect(s.querySelector(`[id="${id}"]`)?.getAttribute("data-testid")).toBe("title-count");
  await click(s.querySelector('input[type="radio"][value="url"]'));
  expect(s.querySelector('input[aria-label="URL"]')?.getAttribute("placeholder")).toBe("https://");
});
