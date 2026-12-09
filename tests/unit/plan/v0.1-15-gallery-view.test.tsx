// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 「届いた」の画面 (src/Gallery.tsx): 暗い部屋で 1 点だけを照明の下の額に飾る (持ち主の決定: UI モック案 B「展示室」)。
// 絵は額の中に、文章は額の中の紙に明朝で、行をそろえて。下に札 (「題」 · 呼び名)。
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { GALLERY, POEM, button, click, render, section, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const room = async () => {
  const el = await render();
  return { el, s: section(el, "届いた") as HTMLElement };
};

test("AC-1: 開くと届いた作品を読み、絵は額 (.frame) の中に写真の URL で出す", async () => {
  const { s } = await room();
  expect(w.calls).toContain("GET gallery");
  const img = s.querySelector(".room .frame img");
  expect(img?.getAttribute("src")).toBe("/api/works/g1/photo");
  expect(img?.getAttribute("alt")).toBe("夕方の川");
  expect(s.querySelectorAll(".frame")).toHaveLength(1);
});

test("AC-2: 札 (.plate) は「題」 · 呼び名", async () => {
  const { s } = await room();
  expect(s.querySelector(".plate")?.textContent).toBe("「夕方の川」 · ゆうやけリス");
});

test("AC-3: 文章は額の中の紙 (.paper) に、題を太字で、改行をそのまま残して出す", async () => {
  w.queue = [GALLERY[1]];
  const { s } = await room();
  const paper = s.querySelector(".frame .paper") as HTMLElement;
  expect(paper.querySelector("b")?.textContent).toBe("冬の朝");
  expect(paper.textContent).toBe(`冬の朝${POEM}`);
  expect(s.querySelector(".frame img")).toBeNull();
  const css = readFileSync("src/style.css", "utf8");
  expect(css).toMatch(/\.paper\s*\{[^}]*white-space:\s*pre-line/);
  expect(css).toMatch(/\.paper\s*\{[^}]*font-family:[^;}]*serif/);
});

test("AC-4: 届いた作品がなければ「いまは届いた作品がありません」と「もう一度さがす」。押すと読み直す", async () => {
  w.queue = [];
  const { s } = await room();
  expect(s.textContent).toContain("いまは届いた作品がありません");
  w.queue = [GALLERY[1]];
  await click(button(s, "もう一度さがす"));
  expect(w.calls.filter((c) => c === "GET gallery")).toHaveLength(2);
  expect(s.querySelector(".paper")).not.toBeNull();
});

test("AC-5: 部屋は暗く、額は金色。色は決まった値 (外からフォントを読まない)", () => {
  const css = readFileSync("src/style.css", "utf8");
  expect(css).toMatch(/\.room\s*\{[^}]*#1a1a19/i);
  expect(css).toMatch(/\.frame\s*\{[^}]*#c9b48a/i);
  expect(css).toMatch(/\.paper\s*\{[^}]*#f3eee3/i);
  expect(css).not.toMatch(/@import|fonts\.googleapis/);
});

test("AC-6: 作品に生の HTML を差し込まない (題に <b> があっても文字のまま出る)", async () => {
  w.queue = [{ ...GALLERY[1], title: "<b>太字</b>", text: "<img src=x onerror=alert(1)>" }];
  const { s } = await room();
  expect(s.querySelector(".paper img")).toBeNull();
  expect(s.querySelector(".paper")?.textContent).toContain("<img src=x onerror=alert(1)>");
  expect(s.querySelector(".plate")?.textContent).toBe("「<b>太字</b>」 · しずかなカモメ");
});
