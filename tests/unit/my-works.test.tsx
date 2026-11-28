// @vitest-environment happy-dom
// 自分の作品 (src/MyWorks.tsx) の、受け入れテストにない分かれ道。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../src/passkey", () => pk);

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
