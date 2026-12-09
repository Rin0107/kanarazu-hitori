// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 「出す」の画面 (src/PostForm.tsx): 種類 (絵・文章・URL) を選び、題 20 字と中身を入れて出す。体験の核 1。
// 個人が分かることは端末でも止める (最重要の指定)。入力欄は画面の幅に収める。
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown, type, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

async function open() {
  const el = await render();
  await tab(el, "出す");
  return { el, s: section(el, "出す") as HTMLElement };
}
const kind = (s: Element, v: "image" | "text" | "url") =>
  s.querySelector(`input[type="radio"][name="kind"][value="${v}"]`);
const title = (s: Element) => s.querySelector('input[aria-label="題"]');
const posts = () => w.calls.filter((c) => c.startsWith("POST works"));

test("AC-1: 種類は「絵」「文章」「URL」の 3 つ。文章を選ぶと題 (20 字) と文章 (400 字) の欄が出る", async () => {
  const { s } = await open();
  const labels = [...s.querySelectorAll('fieldset[aria-label="種類"] label')].map((l) =>
    l.textContent?.trim(),
  );
  expect(labels).toEqual(["絵", "文章", "URL"]);
  await click(kind(s, "text"));
  expect(title(s)?.getAttribute("maxlength")).toBe("20");
  expect(s.querySelector('textarea[aria-label="文章"]')?.getAttribute("maxlength")).toBe("400");
  expect(s.querySelector('input[aria-label="URL"]')).toBeNull();
});

test("AC-2: 題と文章がそろうまで「出す」は押せない。出すと改行つきで送り、自分の作品の画面へ", async () => {
  const { el, s } = await open();
  await click(kind(s, "text"));
  const go = button(s, "出す") as HTMLButtonElement;
  expect(go.disabled).toBe(true);
  await type(title(s), " 冬の朝 ");
  expect(go.disabled).toBe(true);
  await type(s.querySelector('textarea[aria-label="文章"]'), "窓の結露に\n指で描いた猫が");
  expect(go.disabled).toBe(false);
  await click(go);
  expect(posts()).toEqual([
    'POST works {"kind":"text","title":"冬の朝","text":"窓の結露に\\n指で描いた猫が"}',
  ]);
  expect(section(el, "自分の作品")).not.toBeNull();
});

test("AC-3: URL を選ぶと URL の欄が出る。https:// で始まらないものは送らずに知らせる", async () => {
  const { s } = await open();
  await click(kind(s, "url"));
  const url = s.querySelector('input[aria-label="URL"]');
  expect(url?.getAttribute("type")).toBe("url");
  await type(title(s), "小さな時計");
  await type(url, "http://clock.example.app/");
  await click(button(s, "出す"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("URL は https:// で始まるものだけ");
  expect(posts()).toEqual([]);
  await type(url, "https://clock.example.app/");
  await click(button(s, "出す"));
  expect(posts()).toEqual([
    'POST works {"kind":"url","title":"小さな時計","url":"https://clock.example.app/"}',
  ]);
});

test("AC-4: 題や文章に個人が分かることがあれば、送らずに何が見つかったかを出す", async () => {
  const { s } = await open();
  await click(kind(s, "text"));
  await type(title(s), "冬の朝");
  await type(s.querySelector('textarea[aria-label="文章"]'), "感想は 090-1234-5678 まで");
  await click(button(s, "出す"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("個人が分かることは書けません (電話番号)");
  expect(posts()).toEqual([]);
});

test("AC-5: サーバーが断ったら、その文を出して入力は残す", async () => {
  w.routes.works = (m) => (m === "POST" ? [429, { error: "少し待ってください" }] : [200, { works: [] }]);
  const { s } = await open();
  await click(kind(s, "text"));
  await type(title(s), "冬の朝");
  await type(s.querySelector('textarea[aria-label="文章"]'), "窓の結露に");
  await click(button(s, "出す"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("少し待ってください");
  expect((title(s) as HTMLInputElement).value).toBe("冬の朝");
});

test("AC-6: 入力欄は親の幅に縮む (360px でもはみ出さない)", () => {
  const css = readFileSync("src/style.css", "utf8");
  expect(css).toMatch(/box-sizing:\s*border-box/);
  expect(css).toMatch(/\.post\s+(input|textarea)[^{]*\{[^}]*min-width:\s*0/);
  expect(css).toMatch(/\.post\s+(input|textarea)[^{]*\{[^}]*width:\s*100%/);
});
