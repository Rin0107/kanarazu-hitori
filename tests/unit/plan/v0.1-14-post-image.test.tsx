// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 「出す」で絵を選ぶ: 端末で縮めて (src/shrink.ts の shrinkPhoto。Exif・XMP が落ちる) から送る。送る前に縮めたものを見せる。
import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);
const sh = vi.hoisted(() => ({ shrinkPhoto: vi.fn() }));
vi.mock("../../../src/shrink", () => sh);

import {
  button,
  click,
  render,
  section,
  settle,
  setup,
  tab,
  teardown,
  type,
  type World,
} from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
  sh.shrinkPhoto.mockResolvedValue("UklGRg==");
});
afterEach(teardown);

async function open() {
  const el = await render();
  await tab(el, "出す");
  const s = section(el, "出す") as HTMLElement;
  await click(s.querySelector('input[type="radio"][name="kind"][value="image"]'));
  return { el, s };
}
async function pick(s: Element, file: File) {
  const input = s.querySelector('input[type="file"][aria-label="絵"]') as HTMLInputElement;
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  await settle();
}
const posts = () => w.calls.filter((c) => c.startsWith("POST works"));

test("AC-1: 絵を選ぶと、画像だけを受け付けるファイルの欄が出る", async () => {
  const { s } = await open();
  const input = s.querySelector('input[type="file"][aria-label="絵"]');
  expect(input?.getAttribute("accept")).toBe("image/*");
  expect(s.querySelector('textarea[aria-label="文章"]')).toBeNull();
});

test("AC-2: 選んだ絵は縮めてから、縮めたものを見せる。題を入れて出すと、縮めたものだけを送る", async () => {
  const { el, s } = await open();
  const file = new File([new Uint8Array([1, 2, 3])], "river.jpg", { type: "image/jpeg" });
  await pick(s, file);
  expect(sh.shrinkPhoto).toHaveBeenCalledWith(file);
  expect(s.querySelector('img[alt="出す絵"]')?.getAttribute("src")).toBe("data:image/webp;base64,UklGRg==");
  await type(s.querySelector('input[aria-label="題"]'), "夕方の川");
  await click(button(s, "出す"));
  expect(posts()).toEqual(['POST works {"kind":"image","title":"夕方の川","photo":"UklGRg=="}']);
  expect(section(el, "自分の作品")).not.toBeNull();
});

test("AC-3: 絵を選ぶまで「出す」は押せない。縮められなければ知らせて送らない", async () => {
  const { s } = await open();
  await type(s.querySelector('input[aria-label="題"]'), "夕方の川");
  expect((button(s, "出す") as HTMLButtonElement).disabled).toBe(true);
  sh.shrinkPhoto.mockResolvedValueOnce(null);
  await pick(s, new File([new Uint8Array([1])], "big.jpg", { type: "image/jpeg" }));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("絵が大きすぎて縮められません");
  expect((button(s, "出す") as HTMLButtonElement).disabled).toBe(true);
  expect(posts()).toEqual([]);
});
