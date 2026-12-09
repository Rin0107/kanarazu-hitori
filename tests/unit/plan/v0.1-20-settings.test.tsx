// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 「自分の作品」の下の設定: ログイン (Google)・利用規約・プライバシーポリシー・お問い合わせ・ログアウト・アカウントを削除。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, dialog, render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const settings = async (el: Element) => {
  await tab(el, "自分の作品");
  return section(el, "自分の作品")?.querySelector('[aria-label="設定"]') as HTMLElement;
};

test("AC-1: 設定の項目は決まった言葉 (補足の説明文なし)", async () => {
  const el = await render();
  const s = await settings(el);
  for (const name of ["利用規約", "プライバシーポリシー", "お問い合わせ", "ログアウト", "アカウントを削除"])
    expect(button(s, name), name).toBeDefined();
  expect(s.textContent).toContain("Google でログイン中"); // 2026-12-09 ログインは Google だけ
  expect(s.querySelectorAll("p").length).toBe(0);
});

test("AC-2: 設定から規約とポリシーを読める", async () => {
  const el = await render();
  const s = await settings(el);
  await click(button(s, "利用規約"));
  expect(dialog("利用規約")).not.toBeNull();
  await click(button(dialog("利用規約") as Element, "閉じる"));
  await click(button(s, "プライバシーポリシー"));
  expect(dialog("プライバシーポリシー")).not.toBeNull();
});

test("AC-3: ログアウトで、はじめの画面に戻る", async () => {
  const el = await render();
  await click(button(await settings(el), "ログアウト"));
  expect(w.calls).toContain("POST auth/logout");
  expect(button(el, "Google ではじめる")).toBeDefined();
});

test("AC-4: アカウントを削除は確かめてから消し、はじめの画面に戻る。止めれば消さない", async () => {
  const el = await render();
  vi.mocked(confirm).mockReturnValueOnce(false);
  await click(button(await settings(el), "アカウントを削除"));
  expect(w.calls).not.toContain("DELETE account");
  await click(button(await settings(el), "アカウントを削除"));
  expect(w.calls).toContain("DELETE account");
  expect(button(el, "Google ではじめる")).toBeDefined();
});

test("AC-5: お問い合わせは、準備ができるまで送れないことを出す (送る欄はまだない)", async () => {
  const el = await render();
  await click(button(await settings(el), "お問い合わせ"));
  const d = dialog("お問い合わせ") as Element;
  expect(d.textContent).toContain("準備中");
  expect(d.querySelectorAll("input, textarea").length).toBe(0);
});
