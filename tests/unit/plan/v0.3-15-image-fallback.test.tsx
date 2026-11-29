// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 届いた絵が読めなかったとき (消された・通信が切れた) は、壊れた画像の印でなく、額の紙に題と理由を出す。返すことはできる。
import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, settle, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

test("AC-1: 絵が読めなければ、額の紙に題と「絵を読み込めませんでした」", async () => {
  const s = section(await render(), "届いた") as HTMLElement;
  const img = s.querySelector(".frame img") as HTMLImageElement;
  await act(async () => img.dispatchEvent(new Event("error")));
  await settle();
  expect(s.querySelector(".frame img")).toBeNull();
  const paper = s.querySelector(".frame .paper") as HTMLElement;
  expect(paper.querySelector("b")?.textContent).toBe("夕方の川");
  expect(paper.textContent).toContain("絵を読み込めませんでした");
  expect(button(s, "拍手を届ける")).toBeDefined();
});

test("AC-2: 次の絵の作品では、また絵を読みにいく", async () => {
  w.queue.splice(1, 0, { ...(w.queue[0] as object), id: "g9", title: "二枚目" });
  const s = section(await render(), "届いた") as HTMLElement;
  await act(async () => (s.querySelector(".frame img") as HTMLElement).dispatchEvent(new Event("error")));
  await settle();
  await click(button(s, "拍手を届ける"));
  await click(button(s, "次の作品"));
  expect(s.querySelector(".frame img")?.getAttribute("src")).toBe("/api/works/g9/photo");
});
