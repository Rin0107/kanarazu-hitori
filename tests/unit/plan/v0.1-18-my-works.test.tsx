// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 「自分の作品」(src/MyWorks.tsx): 作品ごとに「N人に届いた」と、1 以上の絵文字の数だけ (持ち主:「投稿者は何人に届いたかだけ見えるように」)。体験の核 3。
// 誰が反応したかは出さない。小さな額 (.thumb) に絵か文章の頭を出す。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { click, render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const mine = async () => {
  const el = await render();
  await tab(el, "自分の作品");
  return { el, s: section(el, "自分の作品") as HTMLElement };
};
const rows = (s: Element) => [...s.querySelectorAll('ul[aria-label="作品"] > li')] as HTMLElement[];

test("AC-1: 開くと自分の作品を読み、新しい順に並べる。題と「N人に届いた」", async () => {
  const { s } = await mine();
  expect(w.calls).toContain("GET works");
  const r = rows(s);
  expect(r.map((x) => x.getAttribute("data-id"))).toEqual(["m1", "m2", "m3"]);
  expect(r.map((x) => x.querySelector(".t")?.textContent)).toEqual(["夕方の川", "冬の朝", "時計"]);
  expect(r.map((x) => x.querySelector(".n")?.textContent)).toEqual([
    "3人に届いた",
    "5人に届いた",
    "まだ届いていません",
  ]);
});

test("AC-2: 絵文字は 1 以上のものだけを、👏 ✨ 💛 🌱 の順に「絵文字 数」で出す", async () => {
  const { s } = await mine();
  const rx = rows(s).map((x) => [...x.querySelectorAll(".rx span")].map((e) => e.textContent));
  expect(rx).toEqual([["👏 1", "✨ 2"], ["✨ 1", "💛 3", "🌱 1"], []]);
});

test("AC-3: 絵の作品は小さな額に写真、文章と URL は小さな紙に題", async () => {
  const { s } = await mine();
  const [a, b, c] = rows(s) as [HTMLElement, HTMLElement, HTMLElement];
  expect(a.querySelector(".thumb img")?.getAttribute("src")).toBe("/api/works/m1/photo");
  expect(b.querySelector(".thumb")?.textContent).toBe("冬の朝");
  expect(c.querySelector(".thumb")?.textContent).toBe("時計");
});

test("AC-4: まだ作品がなければ「まだ作品がありません」と、「出す」の画面へ行くボタン", async () => {
  w.routes.works = () => [200, { works: [] }];
  const { el, s } = await mine();
  expect(s.textContent).toContain("まだ作品がありません");
  await click([...s.querySelectorAll("button")].find((b) => b.textContent === "作品を出す"));
  expect(section(el, "出す")).not.toBeNull();
});

test("AC-5: タブを開くたびに読み直す (届いた人数が増えていれば変わる)", async () => {
  const { el } = await mine();
  await tab(el, "届いた");
  await tab(el, "自分の作品");
  expect(w.calls.filter((c) => c === "GET works")).toHaveLength(2);
});
