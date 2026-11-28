// 計画 v0.1 の受け入れテストが使う、App を描く道具 (wk が sha256 で固定する。変えない)
// 使う側のテストは、先頭で "../../../src/passkey" を vi.mock してから、これを import する。
import { act } from "react";
import { createRoot } from "react-dom/client";
import { vi } from "vitest";
import { App } from "../../../src/App";

export type Handler = (method: string, body: unknown, path: string) => [number, unknown];

export const NOW = new Date(2026, 10, 28, 21, 0).getTime();
export const HOUR = 3_600_000;
export const POEM = "窓の結露に\n指で描いた猫が\n昼にはもう\n泣いたあとみたいに\nなっていた";

export const GALLERY = [
  {
    id: "g1",
    kind: "image",
    title: "夕方の川",
    text: null,
    url: null,
    by: "ゆうやけリス",
    createdAt: NOW - HOUR,
  },
  {
    id: "g2",
    kind: "text",
    title: "冬の朝",
    text: POEM,
    url: null,
    by: "しずかなカモメ",
    createdAt: NOW - 2 * HOUR,
  },
  {
    id: "g3",
    kind: "url",
    title: "小さな時計",
    text: null,
    url: "https://clock.example.app/",
    by: "ねむいネコ",
    createdAt: NOW - 3 * HOUR,
  },
];

export const MINE = [
  {
    id: "m1",
    kind: "image",
    title: "夕方の川",
    reached: 3,
    reactions: { "👏": 1, "✨": 2, "💛": 0, "🌱": 0 },
    createdAt: NOW - HOUR,
  },
  {
    id: "m2",
    kind: "text",
    title: "冬の朝",
    reached: 5,
    reactions: { "👏": 0, "✨": 1, "💛": 3, "🌱": 1 },
    createdAt: NOW - 2 * HOUR,
  },
  {
    id: "m3",
    kind: "url",
    title: "時計",
    reached: 0,
    reactions: { "👏": 0, "✨": 0, "💛": 0, "🌱": 0 },
    createdAt: NOW - 3 * HOUR,
  },
];

export interface World {
  routes: Record<string, Handler>;
  calls: string[];
  /** GET gallery が返す順。react と report で先頭が外れる */
  queue: unknown[];
}

/** 2026-11-28 21:00。ログインして同意済みの人として始める。 */
export function setup(): World {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  const world: World = {
    calls: [],
    queue: [...GALLERY],
    routes: {
      me: () => [200, { signedIn: true }],
      profile: () => [200, { agreedVersion: 1, termsVersion: 1, nickname: "まるいクジラ" }],
      agree: () => [200, { ok: true }],
      gallery: () => [200, { work: world.queue[0] ?? null }],
      works: (m) => (m === "POST" ? [201, { id: "new" }] : [200, { works: MINE }]),
      "auth/logout": () => [200, { ok: true }],
      account: () => [200, { ok: true }],
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
      const m = init?.method ?? "GET";
      const path = url.replace("/api/", "");
      world.calls.push(`${m} ${path}${init?.body ? " " + init.body : ""}`);
      const key = path.split("?")[0] as string;
      const step = /^gallery\/[^/]+\/(react|report)$/.test(key)
        ? (): [number, unknown] => {
            world.queue.shift();
            return [200, { ok: true }];
          }
        : undefined;
      const del = /^works\/[^/]+$/.test(key) ? (): [number, unknown] => [200, { ok: true }] : undefined;
      const h = world.routes[key] ?? step ?? del;
      const [status, body] = h
        ? h(m, init?.body ? JSON.parse(init.body) : undefined, key)
        : [404, { error: "見つからない" }];
      return new Response(JSON.stringify(body), { status });
    }),
  );
  vi.stubGlobal(
    "confirm",
    vi.fn(() => true),
  );
  vi.stubGlobal(
    "open",
    vi.fn(() => null),
  );
  return world;
}

export function teardown() {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  localStorage.clear();
  document.body.replaceChildren();
}

export const settle = async () => {
  for (let i = 0; i < 8; i++) await act(async () => {});
};

export async function render(): Promise<HTMLElement> {
  const el = document.createElement("div");
  document.body.appendChild(el);
  await act(async () => createRoot(el).render(<App />));
  await settle();
  return el;
}

export async function click(el: Element | null | undefined) {
  if (!el) throw new Error("押すものがない");
  await act(async () => (el as HTMLElement).click());
  await settle();
}

/** React の制御された入力欄 (input・textarea) に文字を入れる。 */
export async function type(el: Element | null | undefined, text: string) {
  if (!el) throw new Error("入力欄がない");
  const input = el as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")?.set;
  await act(async () => {
    setter?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

export const buttons = (root: Element) => [...root.querySelectorAll("button")];
export const button = (root: Element, text: string) =>
  buttons(root).find((b) => b.textContent?.trim() === text || b.getAttribute("aria-label") === text);

/** 下のタブ (nav[aria-label="画面"]) で画面を変える。 */
export const tab = async (el: Element, name: "届いた" | "出す" | "自分の作品") =>
  click(button(el.querySelector('nav[aria-label="画面"]') as Element, name));

export const dialog = (name: string) => document.querySelector(`[role="dialog"][aria-label="${name}"]`);
export const section = (el: Element, name: string) =>
  el.querySelector(`section[aria-label="${name}"]`) as HTMLElement | null;
