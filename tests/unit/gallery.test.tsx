// @vitest-environment happy-dom
// 届いた (src/Gallery.tsx) の、受け入れテストにない分かれ道。
import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../src/google", () => pk);

import {
  GALLERY,
  button,
  click,
  render,
  section,
  settle,
  setup,
  teardown,
  type World,
} from "./plan/app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

test("URL の作品は、紙に題とホスト名を文字で出す (リンクにしない)", async () => {
  w.queue = [GALLERY[2]];
  const s = section(await render(), "届いた") as HTMLElement;
  const paper = s.querySelector(".frame .paper") as HTMLElement;
  expect(paper.textContent).toBe("小さな時計clock.example.app");
  expect(s.querySelector("a")).toBeNull();
  expect(s.querySelector(".plate")?.textContent).toBe("「小さな時計」 · ねむいネコ");
});

test.each([
  ["http の URL", "http://clock.example.app/"],
  ["URL として読めない文字", "これはURLではない"],
  ["URL がない", null],
])("URL の作品で %s なら、紙は題だけで「開く」を置かない", async (_name, url) => {
  w.queue = [{ ...GALLERY[2], url }];
  const s = section(await render(), "届いた") as HTMLElement;
  expect((s.querySelector(".frame .paper") as HTMLElement).textContent).toBe("小さな時計");
  expect([...s.querySelectorAll("button")].some((b) => b.textContent === "開く")).toBe(false);
});

test("サーバーが断ったらその文を出し、「もう一度さがす」で読み直せる", async () => {
  w.routes.gallery = () => [500, { error: "いまは見られません" }];
  const s = section(await render(), "届いた") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("いまは見られません");
  w.routes.gallery = () => [200, { work: GALLERY[0] }];
  await click(button(s, "もう一度さがす"));
  expect(s.querySelector('[role="alert"]')).toBeNull();
  expect(s.querySelector(".frame img")).not.toBeNull();
});

test("通信そのものが失敗したら決まった文を出す", async () => {
  vi.mocked(fetch).mockImplementation(async (u) => {
    if (String(u).endsWith("/gallery")) throw new TypeError("offline");
    const path = String(u).replace("/api/", "");
    const [, body] = w.routes[path]?.("GET", undefined, path) ?? [404, {}];
    return new Response(JSON.stringify(body), { status: 200 });
  });
  const s = section(await render(), "届いた") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("読み込めませんでした");
});

test("絵文字のボタンの title は名前だけ。送っている間は 4 つとも押せない", async () => {
  const s = section(await render(), "届いた") as HTMLElement;
  const bs = () => [...s.querySelectorAll('[aria-label="絵文字で返す"] button')] as HTMLButtonElement[];
  expect(bs().map((b) => b.title)).toEqual(["拍手", "すてき", "好き", "また見たい"]);
  let done: () => void = () => {};
  vi.mocked(fetch).mockImplementationOnce(
    () => new Promise((ok) => (done = () => ok(new Response(JSON.stringify({ ok: true }))))),
  );
  await act(async () => bs()[0]?.click());
  expect(bs().every((b) => b.disabled)).toBe(true);
  await act(async () => done());
  await settle();
  expect(s.querySelector(".sent")).not.toBeNull();
});

test("通信そのものが失敗したら決まった文を出し、ボタンは残る", async () => {
  const s = section(await render(), "届いた") as HTMLElement;
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError("offline"));
  await click(button(s, "拍手を届ける"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe(
    "届けられませんでした。もう一度ためしてください",
  );
  expect(s.querySelector('[aria-label="絵文字で返す"]')).not.toBeNull();
});

test.each([
  ["サーバーが断ったら、その文", () => [500, { error: "いまは通報できません" }], "いまは通報できません"],
  ["通信そのものが失敗したら、決まった文", null, "通報できませんでした。もう一度ためしてください"],
] as const)("通報を送れなかったら %s を出し、同じ作品を残す (読み直さない)", async (_name, route, text) => {
  const s = section(await render(), "届いた") as HTMLElement;
  if (route) w.routes["gallery/g1/report"] = route as () => [number, unknown];
  else vi.mocked(fetch).mockRejectedValueOnce(new TypeError("offline"));
  const gets = () => w.calls.filter((c) => c === "GET gallery").length;
  const before = gets();
  await click(button(s, "その他"));
  await click(document.querySelector('[role="menu"] [role="menuitem"]'));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe(text);
  expect(gets()).toBe(before);
  expect(s.querySelector(".frame img")).not.toBeNull();
});

test("メニューは「その他」をもう一度押すか、外を押すと閉じる。中を押しても閉じない", async () => {
  const s = section(await render(), "届いた") as HTMLElement;
  const menu = () => document.querySelector('[role="menu"][aria-label="作品のメニュー"]');
  await click(button(s, "その他"));
  expect(button(s, "その他")?.getAttribute("aria-expanded")).toBe("true");
  await click(menu());
  expect(menu()).not.toBeNull();
  await click(s.querySelector(".plate"));
  expect(menu()).toBeNull();
  await click(button(s, "その他"));
  await click(button(s, "その他"));
  expect(menu()).toBeNull();
});
