// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// URL の作品 (小さなアプリなど): 額の紙に題と行き先のホスト名を出す。開く前に「外のページに移ります」と確かめる (idea.md ## 守り)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { GALLERY, button, click, dialog, render, section, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
  w.queue = [GALLERY[2]];
});
afterEach(teardown);

const room = async () => {
  const el = await render();
  return { el, s: section(el, "届いた") as HTMLElement };
};

test("AC-1: 額の紙に題とホスト名 (clock.example.app) を出し、リンク (a) は置かない", async () => {
  const { s } = await room();
  const paper = s.querySelector(".frame .paper") as HTMLElement;
  expect(paper.querySelector("b")?.textContent).toBe("小さな時計");
  expect(paper.textContent).toContain("clock.example.app");
  expect(s.querySelectorAll("a")).toHaveLength(0);
  expect(button(s, "開く")).toBeDefined();
});

test("AC-2: 「開く」は先に確かめのダイアログを出し、行き先の URL を全部見せる。「やめる」なら開かない", async () => {
  const { s } = await room();
  await click(button(s, "開く"));
  const d = dialog("外のページに移ります") as Element;
  expect(d.textContent).toContain("https://clock.example.app/");
  await click(button(d, "やめる"));
  expect(dialog("外のページに移ります")).toBeNull();
  expect(open).not.toHaveBeenCalled();
});

test("AC-3: ダイアログの「開く」で、新しいタブに noopener・noreferrer で開く", async () => {
  const { s } = await room();
  await click(button(s, "開く"));
  await click(button(dialog("外のページに移ります") as Element, "開く"));
  expect(open).toHaveBeenCalledWith("https://clock.example.app/", "_blank", "noopener,noreferrer");
  expect(dialog("外のページに移ります")).toBeNull();
});

test("AC-4: https でない URL が届いても開かない (ボタンを置かない)", async () => {
  w.queue = [{ ...GALLERY[2], url: "javascript:alert(1)" }];
  const { s } = await room();
  expect(button(s, "開く")).toBeUndefined();
  expect(s.textContent).not.toContain("javascript:");
});
