// @vitest-environment happy-dom
// 出すの画面 (src/PostForm.tsx) の、受け入れテストにない分かれ道。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../src/passkey", () => pk);

import { button, click, render, section, setup, tab, teardown, type, type World } from "./plan/app-harness";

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
