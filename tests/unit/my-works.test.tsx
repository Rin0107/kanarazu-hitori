// @vitest-environment happy-dom
// 自分の作品 (src/MyWorks.tsx) の、受け入れテストにない分かれ道。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown, type World } from "./plan/app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

test("サーバーが断ったらその文を出し、一覧は出さない", async () => {
  w.routes.works = () => [500, { error: "いまは見られません" }];
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("いまは見られません");
  expect(s.querySelector("ul")).toBeNull();
});

test("応答の形が違えば固定の文を出す", async () => {
  w.routes.works = () => [200, { works: "x" }];
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toBeTruthy();
});

test("誰が返したかは出さない (呼び名・利用者の ID を出さない)", async () => {
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  expect(s.textContent).not.toMatch(/by|user|u[0-9]/);
});

test("消すの応答の形が違えば固定の文を出し、一覧に残す", async () => {
  w.routes["works/m1"] = () => [200, { nope: 1 }];
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  await click(button(s.querySelector('li[data-id="m1"]') as Element, "消す"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBeTruthy();
  expect(s.querySelector('li[data-id="m1"]')).not.toBeNull();
});

test("お問い合わせのダイアログは「閉じる」で閉じる", async () => {
  const el = await render();
  await tab(el, "自分の作品");
  const set = (section(el, "自分の作品") as HTMLElement).querySelector('[aria-label="設定"]') as Element;
  await click(button(set, "お問い合わせ"));
  await click(
    button(document.querySelector('[role="dialog"][aria-label="お問い合わせ"]') as Element, "閉じる"),
  );
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

test.each([
  ["サーバーの文", [500, { error: "いまは消せません" }], "いまは消せません"],
  ["形が違う応答", [200, { nope: 1 }], null],
] as const)("アカウントを削除に失敗したら (%s)、はじめの画面へ移らず理由を出す", async (_n, res, text) => {
  w.routes.account = () => res as [number, unknown];
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  await click(button(s.querySelector('[aria-label="設定"]') as Element, "アカウントを削除"));
  expect(w.calls).toContain("DELETE account");
  const alert = s.querySelector('[role="alert"]')?.textContent;
  if (text === null) expect(alert).toBeTruthy();
  else expect(alert).toBe(text);
  expect(button(el, "はじめる")).toBeUndefined();
  expect(s.querySelector('[aria-label="設定"]')).not.toBeNull();
});

test("パスキーのころの人 (Google がまだ) には、設定に「Google をつなぐ」。移れなければ理由を出す", async () => {
  w.routes["auth/google"] = () => [200, { linked: false }];
  const el = await render();
  await tab(el, "自分の作品");
  const s = section(el, "自分の作品") as HTMLElement;
  const set = s.querySelector('[aria-label="設定"]') as Element;
  expect(set.textContent).not.toContain("Google でログイン中");
  pk.startGoogle.mockRejectedValueOnce(new Error("x"));
  await click(button(set, "Google をつなぐ"));
  expect(pk.startGoogle).toHaveBeenCalledTimes(1);
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("Google の画面へ移れませんでした");
});

test("Google がつながっていれば (読めなくても)「Google でログイン中」だけ", async () => {
  for (const answer of [() => [200, { linked: true }], () => [500, { error: "x" }]] as const) {
    w.routes["auth/google"] = answer as never;
    const el = await render();
    await tab(el, "自分の作品");
    const set = (section(el, "自分の作品") as HTMLElement).querySelector('[aria-label="設定"]') as Element;
    expect(button(set, "Google をつなぐ")).toBeUndefined();
    expect(set.textContent).toContain("Google でログイン中");
    document.body.replaceChildren();
  }
});
