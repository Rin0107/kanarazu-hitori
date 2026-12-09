// @vitest-environment happy-dom
// 出すの画面 (src/PostForm.tsx) の、受け入れテストにない分かれ道。
import { act } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../src/google", () => pk);
const sh = vi.hoisted(() => ({ shrinkPhoto: vi.fn() }));
vi.mock("../../src/shrink", () => sh);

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
} from "./plan/app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

async function open() {
  const el = await render();
  await tab(el, "出す");
  return section(el, "出す") as HTMLElement;
}
const kind = (s: Element, v: string) => s.querySelector(`input[name="kind"][value="${v}"]`);
const title = (s: Element) => s.querySelector('input[aria-label="題"]');
const posts = () => w.calls.filter((c) => c.startsWith("POST works"));
const alert = (s: Element) => s.querySelector('[role="alert"]')?.textContent;

test("初めは絵が選ばれていて、絵の「出す」はまだ押せない", async () => {
  const s = await open();
  expect((kind(s, "image") as HTMLInputElement).checked).toBe(true);
  await type(title(s), "夕方の川");
  expect((button(s, "出す") as HTMLButtonElement).disabled).toBe(true);
  expect(s.querySelector("textarea")).toBeNull();
});

test("題に個人が分かることがあれば、文章より先に知らせて送らない", async () => {
  const s = await open();
  await click(kind(s, "text"));
  await type(title(s), "a@example.com");
  await type(s.querySelector("textarea"), "090-1234-5678");
  await click(button(s, "出す"));
  expect(alert(s)).toBe("個人が分かることは書けません (メールアドレス)");
  expect(posts()).toEqual([]);
});

test("URL として読めないものは送らない", async () => {
  const s = await open();
  await click(kind(s, "url"));
  await type(title(s), "時計");
  await type(s.querySelector('input[aria-label="URL"]'), "あいう");
  await click(button(s, "出す"));
  expect(alert(s)).toBe("URL は https:// で始まるものだけ");
  expect(posts()).toEqual([]);
});

test("種類を変えると知らせは消える", async () => {
  const s = await open();
  await click(kind(s, "url"));
  await type(title(s), "時計");
  await type(s.querySelector('input[aria-label="URL"]'), "http://x.example/");
  await click(button(s, "出す"));
  expect(alert(s)).toBeTruthy();
  await click(kind(s, "text"));
  expect(alert(s)).toBeUndefined();
});

test("通信そのものが失敗したら決まった文を出し、入力は残す", async () => {
  const s = await open();
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError("offline"));
  await click(kind(s, "text"));
  await type(title(s), "冬の朝");
  await type(s.querySelector("textarea"), "窓の結露に");
  await click(button(s, "出す"));
  expect(alert(s)).toBe("出せませんでした。もう一度ためしてください");
  expect((title(s) as HTMLInputElement).value).toBe("冬の朝");
});

describe("絵", () => {
  async function pick(s: Element, files: File[]) {
    const input = s.querySelector('input[type="file"][aria-label="絵"]') as HTMLInputElement;
    Object.defineProperty(input, "files", { value: files, configurable: true });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    await settle();
  }
  const img = (s: Element) => s.querySelector('img[alt="出す絵"]');
  const file = () => new File([new Uint8Array([1])], "a.jpg", { type: "image/jpeg" });

  test("WebP でないものは JPEG として見せる", async () => {
    sh.shrinkPhoto.mockResolvedValueOnce("/9j/4A==");
    const s = await open();
    await pick(s, [file()]);
    expect(img(s)?.getAttribute("src")).toBe("data:image/jpeg;base64,/9j/4A==");
    expect(img(s)?.className).toBe("preview");
  });

  test("縮めるのが失敗したら知らせ、選び直しで消えたら絵も持たない", async () => {
    sh.shrinkPhoto.mockRejectedValueOnce(new Error("not an image"));
    const s = await open();
    await pick(s, [file()]);
    expect(alert(s)).toBe("絵が大きすぎて縮められません");
    sh.shrinkPhoto.mockResolvedValueOnce("UklGRg==");
    await pick(s, [file()]);
    expect(alert(s)).toBeUndefined();
    expect(img(s)).not.toBeNull();
    await pick(s, []);
    expect(img(s)).toBeNull();
  });

  test("題に個人が分かることがあれば、絵でも送らない", async () => {
    sh.shrinkPhoto.mockResolvedValueOnce("UklGRg==");
    const s = await open();
    await pick(s, [file()]);
    await type(title(s), "@my_account");
    await click(button(s, "出す"));
    expect(alert(s)).toBe("個人が分かることは書けません (SNS の ID)");
    expect(posts()).toEqual([]);
  });
});
