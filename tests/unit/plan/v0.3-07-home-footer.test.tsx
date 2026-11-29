// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// ログアウトとアカウントの削除は「自分の作品」の下の設定にだけ置く。全部のタブの上に出ていた footer を外す (評価 1: 設定と重なる)。
// 下のタブ (固定) が中身に重ならないよう、ホームの main (.home) の下に余白をとる。
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { buttons, render, setup, tab, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const named = (el: Element, name: string) => buttons(el).filter((b) => b.textContent?.trim() === name);

test("AC-1: 「届いた」「出す」にはログアウトもアカウントの削除もない。footer もない", async () => {
  const el = await render();
  expect(el.querySelector("footer")).toBeNull();
  for (const t of ["届いた", "出す"] as const) {
    await tab(el, t);
    expect(named(el, "ログアウト"), t).toHaveLength(0);
    expect(named(el, "アカウントと全データを消す"), t).toHaveLength(0);
    expect(named(el, "アカウントを削除"), t).toHaveLength(0);
  }
});

test("AC-2: 「自分の作品」の設定に、ログアウトとアカウントを削除が 1 つずつ", async () => {
  const el = await render();
  await tab(el, "自分の作品");
  expect(named(el, "ログアウト")).toHaveLength(1);
  expect(named(el, "アカウントを削除")).toHaveLength(1);
  expect(named(el, "アカウントと全データを消す")).toHaveLength(0);
});

test("AC-3: ホームの main は .home。.home の下の余白は env(safe-area-inset-bottom) を足して、タブの分をあける", async () => {
  const el = await render();
  expect(el.querySelector("main.home nav.tabs")).not.toBeNull();
  const css = readFileSync("src/style.css", "utf8").replace(/\s+/g, " ");
  const rule = css.match(/(^|\})\s*\.home\s*\{([^}]*)\}/)?.[2] ?? "";
  expect(rule).toMatch(/padding-bottom:\s*calc\([^;]*env\(safe-area-inset-bottom\)[^;]*\)/);
});
