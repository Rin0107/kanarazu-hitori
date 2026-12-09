// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 返すのは絵文字 (👏 ✨ 💛 🌱) を 1 つ押すだけで、押せば届く (持ち主:「ひとこと投稿はいらない」)。体験の核 2。
// 押すと「届けました」と出て、「次の作品」で次が届く。言葉の欄は置かない。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const room = async () => {
  const el = await render();
  return { el, s: section(el, "届いた") as HTMLElement };
};
const bar = (s: Element) => s.querySelector('[aria-label="絵文字で返す"]') as HTMLElement;

test("AC-1: 絵文字のボタンは 4 つ。名前は「拍手を届ける」「すてきを届ける」「好きを届ける」「また見たいを届ける」。言葉の欄はない", async () => {
  const { s } = await room();
  const bs = [...bar(s).querySelectorAll("button")];
  expect(bs.map((b) => b.textContent)).toEqual(["👏", "✨", "💛", "🌱"]);
  expect(bs.map((b) => b.getAttribute("aria-label"))).toEqual([
    "拍手を届ける",
    "すてきを届ける",
    "好きを届ける",
    "また見たいを届ける",
  ]);
  expect(s.querySelectorAll("input, textarea")).toHaveLength(0);
});

test("AC-2: 押すとその作品に絵文字を送り、ボタンの代わりに「届けました」と押した絵文字が出る", async () => {
  const { s } = await room();
  await click(button(s, "すてきを届ける"));
  expect(w.calls).toContain('POST gallery/g1/react {"emoji":"✨"}');
  expect(bar(s)).toBeNull();
  const sent = s.querySelector(".sent") as HTMLElement;
  expect(sent.querySelector("b")?.textContent).toBe("✨");
  expect(sent.textContent).toContain("届けました");
});

test("AC-3: 「次の作品」で次が届く。最後まで返すと「いまは届いた作品がありません」", async () => {
  const { s } = await room();
  await click(button(s, "拍手を届ける"));
  await click(button(s, "次の作品"));
  expect(s.querySelector(".paper b")?.textContent).toBe("冬の朝");
  await click(button(s, "好きを届ける"));
  await click(button(s, "次の作品"));
  expect(s.querySelector(".plate")?.textContent).toBe("「小さな時計」 · ねむいネコ");
  await click(button(s, "また見たいを届ける"));
  await click(button(s, "次の作品"));
  expect(s.textContent).toContain("いまは届いた作品がありません");
  expect(w.calls.filter((c) => c.includes("/react"))).toHaveLength(3);
});

test("AC-4: 送れなかったらサーバーの文を出し、ボタンは残る", async () => {
  const { s } = await room();
  w.routes["gallery/g1/react"] = () => [429, { error: "少し待ってください" }];
  await click(button(s, "拍手を届ける"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("少し待ってください");
  expect(bar(s)).not.toBeNull();
});
