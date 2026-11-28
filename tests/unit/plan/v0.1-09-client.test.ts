// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 画面からサーバーを呼ぶ関数 (src/client.ts の api)。答えは zod で検査してから使う。
import { afterEach, expect, test, vi } from "vitest";
import { api, workPhotoUrl } from "../../../src/client";

afterEach(() => vi.unstubAllGlobals());

function stub(body: unknown, status = 200) {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", f);
  return f;
}
const sent = (f: ReturnType<typeof stub>) => {
  const [url, init] = f.mock.calls.at(-1) as unknown as [string, { method: string; body?: string }];
  return `${init.method} ${url}${init.body ? " " + init.body : ""}`;
};

const G = {
  id: "w1",
  kind: "text",
  title: "冬の朝",
  text: "窓の結露に",
  url: null,
  by: "しずかなカモメ",
  createdAt: 1,
};
const M = {
  id: "w1",
  kind: "image",
  title: "夕方の川",
  reached: 3,
  reactions: { "👏": 1, "✨": 2, "💛": 0, "🌱": 0 },
  createdAt: 1,
};

test("AC-1: profile・agree", async () => {
  stub({ agreedVersion: 0, termsVersion: 1, nickname: "しずかなカモメ" });
  expect(await api.profile()).toEqual({ agreedVersion: 0, termsVersion: 1, nickname: "しずかなカモメ" });
  const f = stub({ ok: true });
  await api.agree(1);
  expect(sent(f)).toBe('POST /api/agree {"version":1}');
});

test("AC-2: post は POST works で ID を返す (文章・URL・絵)", async () => {
  const f = stub({ id: "new" }, 201);
  expect(await api.post({ kind: "text", title: "冬の朝", text: "窓" })).toEqual({ id: "new" });
  expect(sent(f)).toBe('POST /api/works {"kind":"text","title":"冬の朝","text":"窓"}');
  await api.post({ kind: "url", title: "時計", url: "https://a.example/" });
  expect(sent(f)).toBe('POST /api/works {"kind":"url","title":"時計","url":"https://a.example/"}');
  await api.post({ kind: "image", title: "川", photo: "AAAA" });
  expect(sent(f)).toBe('POST /api/works {"kind":"image","title":"川","photo":"AAAA"}');
});

test("AC-3: gallery は届いた作品か null。react は絵文字を送る。409・404 はサーバーの文で投げる", async () => {
  stub({ work: G });
  expect(await api.gallery()).toEqual(G);
  stub({ work: null });
  expect(await api.gallery()).toBeNull();
  const f = stub({ ok: true });
  await api.react("w1", "✨");
  expect(sent(f)).toBe('POST /api/gallery/w1/react {"emoji":"✨"}');
  stub({ error: "見つからない" }, 404);
  await expect(api.react("w1", "👏")).rejects.toThrow("見つからない");
});

test("AC-4: works・deleteWork・report と、写真の URL", async () => {
  stub({ works: [M] });
  expect(await api.works()).toEqual([M]);
  let f = stub({ ok: true });
  await api.deleteWork("w1");
  expect(sent(f)).toBe("DELETE /api/works/w1");
  f = stub({ ok: true });
  await api.report("w1");
  expect(sent(f)).toBe("POST /api/gallery/w1/report");
  expect(workPhotoUrl("w1")).toBe("/api/works/w1/photo");
});

test("AC-5: 形の違う答えは投げる (知らない kind・絵文字が足りない・作者の ID がある など)", async () => {
  stub({ work: { ...G, kind: "video" } });
  await expect(api.gallery()).rejects.toThrow();
  stub({ works: [{ ...M, reactions: { "👏": 1 } }] });
  await expect(api.works()).rejects.toThrow();
  stub({ work: { ...G, userId: "u1" } });
  await expect(api.gallery()).rejects.toThrow();
});

test("AC-6: ID は URL の中でエスケープする", async () => {
  const f = stub({ ok: true });
  await api.report("a/b");
  expect(sent(f)).toBe("POST /api/gallery/a%2Fb/report");
  expect(workPhotoUrl("a/b")).toBe("/api/works/a%2Fb/photo");
});
