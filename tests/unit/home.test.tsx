// @vitest-environment happy-dom
// ログインの前の画面 (Welcome)・ログインしたあとの読み込み・ログアウトとアカウントの削除。
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../src/passkey", () => pk);

import { App } from "../../src/App";

type Handler = (method: string) => [number, unknown];
let routes: Record<string, Handler>;
let calls: string[];

beforeEach(() => {
  calls = [];
  routes = {
    me: () => [200, { signedIn: true }],
    profile: () => [200, { agreedVersion: 1, termsVersion: 1, nickname: "まるいクジラ" }],
    "auth/logout": () => [200, { ok: true }],
    account: () => [200, { ok: true }],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { method?: string }) => {
      const path = url.replace("/api/", "");
      const m = init?.method ?? "GET";
      calls.push(`${m} ${path}`);
      const h = routes[path];
      const [status, body] = h ? h(m) : [404, { error: "見つからない" }];
      return new Response(JSON.stringify(body), { status });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  document.body.replaceChildren();
});

async function render(): Promise<HTMLElement> {
  const el = document.createElement("div");
  document.body.appendChild(el);
  await act(async () => createRoot(el).render(<App />));
  for (let i = 0; i < 4; i++) await act(async () => {});
  return el;
}

const click = async (el: Element | null | undefined) => {
  if (!el) throw new Error("押すものがない");
  await act(async () => (el as HTMLElement).click());
  for (let i = 0; i < 4; i++) await act(async () => {});
};
const button = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const signedOut = () => {
  routes.me = () => [401, { error: "ログインしていない" }];
};

describe("ログインの前 (Welcome)", () => {
  test("目標と、パスキーで始める・ログインのボタン", async () => {
    signedOut();
    const el = await render();
    expect(el.querySelector('[data-testid="goal"]')).not.toBeNull();
    expect(button(el, "はじめる")).toBeDefined();
    expect(button(el, "パスキーでログイン")).toBeDefined();
  });

  test("はじめる: 名前を聞かず、アプリの名前でパスキーを作り、入る", async () => {
    signedOut();
    pk.register.mockResolvedValue(undefined);
    const el = await render();
    await click(button(el, "はじめる"));
    expect(pk.register).toHaveBeenCalledWith("kanarazu-hitori");
    expect(calls).toContain("GET profile");
    expect(el.querySelector('nav[aria-label="画面"]')).not.toBeNull();
  });

  test("ログインに失敗すれば理由を出す。Error でなければ決まった文", async () => {
    signedOut();
    pk.login.mockRejectedValueOnce(new Error("取り消した"));
    const el = await render();
    await click(button(el, "パスキーでログイン"));
    expect(el.querySelector('[role="alert"]')?.textContent).toBe("取り消した");
    pk.login.mockRejectedValueOnce("x");
    await click(button(el, "パスキーでログイン"));
    expect(el.querySelector('[role="alert"]')?.textContent).toBe("失敗した");
  });
});

describe("ログインしたあと", () => {
  test("同意を読む途中でセッションが切れたら (401)、ログインの前に戻る", async () => {
    routes.profile = () => [401, { error: "ログインしていない" }];
    const el = await render();
    expect(button(el, "はじめる")).toBeDefined();
  });

  test("ほかの失敗は理由を出し、「もう一度読み込む」でやり直せる。「はじめの画面に戻る」で Welcome へ", async () => {
    let fail = true;
    routes.profile = () =>
      fail ? [500, { error: "混んでいる" }] : [200, { agreedVersion: 1, termsVersion: 1, nickname: "a" }];
    const el = await render();
    expect(el.querySelector('[role="alert"]')?.textContent).toBe("混んでいる");
    await click(button(el, "もう一度読み込む"));
    expect(el.querySelector('[role="alert"]')?.textContent).toBe("混んでいる");
    expect(calls.filter((c) => c === "GET profile")).toHaveLength(2);
    fail = false;
    await click(button(el, "もう一度読み込む"));
    expect(el.querySelector('nav[aria-label="画面"]')).not.toBeNull();

    fail = true;
    const el2 = await render();
    await click(button(el2, "はじめの画面に戻る"));
    expect(button(el2, "はじめる")).toBeDefined();
  });

  test("ログアウトで戻る (失敗しても)", async () => {
    const el = await render();
    await click(button(el, "ログアウト"));
    expect(calls).toContain("POST auth/logout");
    expect(button(el, "はじめる")).toBeDefined();

    routes["auth/logout"] = () => [500, { error: "x" }];
    const el2 = await render();
    await click(button(el2, "ログアウト"));
    expect(button(el2, "はじめる")).toBeDefined();
  });

  test("アカウントを消す: 確かめてから消して戻る。やめれば消さない", async () => {
    const ask = vi.fn(() => false);
    vi.stubGlobal("confirm", ask);
    const el = await render();
    await click(button(el, "アカウントと全データを消す"));
    expect(ask).toHaveBeenCalled();
    expect(calls).not.toContain("DELETE account");
    expect(el.querySelector('nav[aria-label="画面"]')).not.toBeNull();

    ask.mockReturnValue(true);
    await click(button(el, "アカウントと全データを消す"));
    expect(calls).toContain("DELETE account");
    expect(button(el, "はじめる")).toBeDefined();
  });
});
