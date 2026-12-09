import { afterEach, describe, expect, test, vi } from "vitest";

import { z } from "zod";
import { api, ApiError, call } from "../../src/client";
import { finishGoogle, startGoogle } from "../../src/google";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function stubFetch(...answers: [number, unknown][]) {
  const f = vi.fn(async () => {
    const [status, body] = answers.shift() ?? [500, null];
    return new Response(body === undefined ? "not json" : JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", f);
  return f;
}

describe("call", () => {
  test("GET は本文なし、送るときは JSON。同じ origin の Cookie を付ける", async () => {
    const f = stubFetch([200, { ok: true }], [200, { ok: true }]);
    await call("me", z.object({ ok: z.boolean() }));
    expect(f).toHaveBeenLastCalledWith("/api/me", {
      method: "GET",
      credentials: "same-origin",
      headers: {},
      body: undefined,
    });
    await call("x", z.object({ ok: z.boolean() }), { method: "POST", body: { a: 1 } });
    expect(f).toHaveBeenLastCalledWith("/api/x", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: '{"a":1}',
    });
  });
  test("失敗はサーバーの文言か、なければ状態の番号で ApiError", async () => {
    stubFetch([400, { error: "服の形が違う" }], [502, undefined]);
    await expect(call("a", z.unknown())).rejects.toEqual(new ApiError(400, "服の形が違う"));
    const e = await call("a", z.unknown()).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).status).toBe(502);
    expect((e as ApiError).message).toBe("失敗した (502)");
  });
  test("失敗の答えが JSON でも形が違えば「答えの形が違う」", async () => {
    stubFetch([400, { nope: 1 }]);
    await expect(call("a", z.unknown())).rejects.toEqual(new ApiError(400, "答えの形が違う"));
  });
  test("答えの形が違えば止まる", async () => {
    stubFetch([200, { nope: 1 }]);
    await expect(call("a", z.object({ ok: z.boolean() }))).rejects.toThrow();
  });
});

describe("api", () => {
  test("それぞれの道と方法", async () => {
    const outfit = {
      id: "o",
      wornOn: "2026-11-15",
      tempMax: 1,
      tempMin: 0,
      humidity: 1,
      precip: 0,
      itemIds: ["a"],
    };
    const f = stubFetch(
      [200, { signedIn: true }],
      [200, { ok: true }],
      [200, { ok: true }],
      [200, { clothes: [{ id: "a", kind: "top", warmth: 1, label: "", createdAt: 1 }] }],
      [201, { id: "a" }],
      [200, { ok: true }],
      [200, { outfits: [outfit] }],
      [201, { id: "o" }],
    );
    expect(await api.me()).toEqual({ signedIn: true });
    await api.logout();
    await api.deleteAccount();
    expect((await api.clothes())[0]?.id).toBe("a");
    expect(await api.addClothing({ kind: "top", warmth: 1, label: "", photo: "AA==" })).toEqual({ id: "a" });
    await api.deleteClothing("a/b");
    expect(await api.outfits()).toEqual([outfit]);
    const rest = { wornOn: outfit.wornOn, tempMax: 1, tempMin: 0, humidity: 1, precip: 0, itemIds: ["a"] };
    await api.addOutfit(rest);
    expect(
      f.mock.calls.map(
        (c) => `${(c as unknown as [string, { method: string }])[1].method} ${(c as unknown[])[0]}`,
      ),
    ).toEqual([
      "GET /api/me",
      "POST /api/auth/logout",
      "DELETE /api/account",
      "GET /api/clothes",
      "POST /api/clothes",
      "DELETE /api/clothes/a%2Fb",
      "GET /api/outfits",
      "POST /api/outfits",
    ]);
    expect(api.photoUrl("a b")).toBe("/api/clothes/a%20b/photo");
  });
});

describe("google", () => {
  const loc = (hash: string) => ({ hash, pathname: "/", search: "?a=1" });
  test("はじめる: サーバーから Google の URL をもらい、そこへ移る", async () => {
    const f = stubFetch([200, { url: "https://accounts.example/auth?x=1" }]);
    const go = vi.fn();
    await startGoogle(go);
    expect(go).toHaveBeenCalledWith("https://accounts.example/auth?x=1");
    const [url, init] = f.mock.calls[0] as unknown as [string, { method: string; body?: string }];
    expect([url, init.method, init.body]).toEqual(["/api/auth/google/start", "POST", undefined]);
  });
  test("はじめる: https でない URL・準備ができていなければ移らない", async () => {
    const go = vi.fn();
    stubFetch([200, { url: "javascript:alert(1)" }]);
    await expect(startGoogle(go)).rejects.toThrow();
    stubFetch([503, { error: "Google のログインの準備ができていない" }]);
    await expect(startGoogle(go)).rejects.toThrow("Google のログインの準備ができていない");
    expect(go).not.toHaveBeenCalled();
  });
  test("はじめる: 既定は今の画面を Google へ移す", async () => {
    stubFetch([200, { url: "https://accounts.example/auth" }]);
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign } });
    await startGoogle();
    expect(assign).toHaveBeenCalledWith("https://accounts.example/auth");
  });
  test("戻り: id_token と state をサーバーに渡し、URL から消す", async () => {
    const f = stubFetch([200, { ok: true }]);
    const hist = { replaceState: vi.fn() };
    expect(await finishGoogle(loc("#state=s1&id_token=a.b.c"), hist)).toBe(true);
    expect(hist.replaceState).toHaveBeenCalledWith(null, "", "/?a=1");
    const [url, init] = f.mock.calls[0] as unknown as [string, { method: string; body: string }];
    expect([url, init.method, JSON.parse(init.body)]).toEqual([
      "/api/auth/google/finish",
      "POST",
      { state: "s1", idToken: "a.b.c" },
    ]);
  });
  test("戻りでなければ何もしない (既定は今の画面の URL)", async () => {
    const f = stubFetch();
    const hist = { replaceState: vi.fn() };
    expect(await finishGoogle(loc(""), hist)).toBe(false);
    expect(await finishGoogle(loc("#top"), hist)).toBe(false);
    vi.stubGlobal("window", { location: loc(""), history: hist });
    expect(await finishGoogle()).toBe(false);
    expect(hist.replaceState).not.toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
  });
  test("やめた (error)・state がない・確かめられなければ例外。URL からは消す", async () => {
    const hist = { replaceState: vi.fn() };
    await expect(finishGoogle(loc("#error=access_denied&state=s"), hist)).rejects.toThrow(
      "Google でのログインをやめた",
    );
    await expect(finishGoogle(loc("#id_token=a.b.c"), hist)).rejects.toThrow("Google でのログインをやめた");
    stubFetch([401, { error: "Google でのログインを確かめられない" }]);
    await expect(finishGoogle(loc("#state=s&id_token=a.b.c"), hist)).rejects.toThrow(
      "Google でのログインを確かめられない",
    );
    stubFetch([200, { ok: false }]);
    await expect(finishGoogle(loc("#state=s&id_token=a.b.c"), hist)).rejects.toThrow();
    expect(hist.replaceState).toHaveBeenCalledTimes(4);
    stubFetch([200, { ok: false }]);
    await expect(api.logout()).rejects.toThrow();
  });
});
