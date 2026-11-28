// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// POST /api/works: 作品 (文章か URL) を出す (体験の核 1)。題は 20 字・文章は 400 字・URL は https だけで 300 字まで。
// 規約に同意していなければ 403。題と文章に個人が分かることは 400 (最重要の指定)。1 日に 5 点・持てるのは 20 点まで。
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { HOUR, NOW, world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});
const poem = { kind: "text", title: "冬の朝", text: "窓の結露に\n指で描いた猫が" };
const link = { kind: "url", title: "小さな時計のアプリ", url: "https://clock.example.app/" };
const post = (cookie: string, body: unknown, now = NOW) => w.call("POST", "works", { cookie, now, body });

test("AC-1: 文章の作品は 201 で ID を返す。題の前後の空白は落とし、文章の改行は残す", async () => {
  const cookie = await w.member();
  const r = await post(cookie, { ...poem, title: "  冬の朝 " });
  expect(r.status).toBe(201);
  expect(r.body).toEqual({ id: expect.stringMatching(/^[A-Za-z0-9_-]{8,64}$/) });
  expect(w.d1.rows("SELECT kind, title, text, url, photo FROM works")).toEqual([
    { kind: "text", title: "冬の朝", text: "窓の結露に\n指で描いた猫が", url: null, photo: null },
  ]);
});

test("AC-2: URL の作品は https だけ。題は URL の検査をするが、URL の欄は止めない", async () => {
  const cookie = await w.member();
  expect((await post(cookie, link)).status).toBe(201);
  expect(w.d1.rows("SELECT kind, title, text, url FROM works")).toEqual([
    { kind: "url", title: "小さな時計のアプリ", text: null, url: "https://clock.example.app/" },
  ]);
  for (const url of [
    "http://clock.example.app/",
    "javascript:alert(1)",
    "clock.example.app",
    "https://",
    "",
  ]) {
    const r = await post(cookie, { ...link, url });
    expect([r.status, r.body], url).toEqual([400, { error: "URL は https:// で始まるものだけ" }]);
  }
  const long = await post(cookie, { ...link, url: `https://a.example/${"x".repeat(300)}` });
  expect([long.status, long.body]).toEqual([400, { error: "URL は 300 字まで" }]);
});

test("AC-3: 題は 20 字・文章は 400 字まで。空・知らない種類・制御文字は 400", async () => {
  const cookie = await w.member();
  expect((await post(cookie, { ...poem, title: "あ".repeat(20), text: "い".repeat(400) })).status).toBe(201);
  const t = await post(cookie, { ...poem, title: "あ".repeat(21) });
  expect([t.status, t.body]).toEqual([400, { error: "題は 20 字まで" }]);
  const x = await post(cookie, { ...poem, text: "い".repeat(401) });
  expect([x.status, x.body]).toEqual([400, { error: "文章は 400 字まで" }]);
  for (const bad of [
    { ...poem, title: "  " },
    { ...poem, text: " \n " },
    { ...poem, kind: "video" },
    { kind: "text", title: "題" },
    { kind: "url", title: "題" },
    { title: "題", text: "本文" },
  ])
    expect((await post(cookie, bad)).status, JSON.stringify(bad)).toBe(400);
  const ctl = await post(cookie, { ...poem, title: "冬\u0007の朝" });
  expect([ctl.status, ctl.body]).toEqual([400, { error: "使えない文字がある" }]);
  const ctl2 = await post(cookie, { ...poem, text: "冬の\u0000朝" });
  expect(ctl2.status).toBe(400);
  expect(w.d1.rows("SELECT count(*) AS n FROM works")).toEqual([{ n: 1 }]);
});

test("AC-4: 個人が分かる題・文章は 400 で、何が見つかったかを返す。残らない", async () => {
  const cookie = await w.member();
  const r = await post(cookie, { ...poem, text: "感想は 090-1234-5678 まで" });
  expect([r.status, r.body]).toEqual([400, { error: "個人が分かることは書けません (電話番号)" }]);
  const r2 = await post(cookie, { ...link, title: "@taro_123 の時計" });
  expect(r2.body).toEqual({ error: "個人が分かることは書けません (SNS の ID)" });
  const r3 = await post(cookie, { ...poem, text: "続きは https://example.com で" });
  expect(r3.body).toEqual({ error: "個人が分かることは書けません (URL)" });
  expect(w.d1.rows("SELECT id FROM works")).toEqual([]);
});

test("AC-5: 規約に同意していなければ 403。ログインしていなければ 401", async () => {
  const cookie = await w.signUp();
  const r = await post(cookie, poem);
  expect([r.status, r.body]).toEqual([403, { error: "規約に同意していない" }]);
  expect((await w.call("POST", "works", { body: poem })).status).toBe(401);
});

test("AC-6: 同じ人は 24 時間に 5 点まで (429)。24 時間たてばまた出せる", async () => {
  const cookie = await w.member();
  for (let i = 0; i < 5; i++)
    expect((await post(cookie, { ...poem, title: `作品${i}` }, NOW + i * HOUR)).status, String(i)).toBe(201);
  const r = await post(cookie, { ...poem, title: "6 点め" }, NOW + 5 * HOUR);
  expect([r.status, r.body]).toEqual([429, { error: "少し待ってください" }]);
  expect((await post(cookie, { ...poem, title: "次の日" }, NOW + 24 * HOUR + 1)).status).toBe(201);
});

test("AC-7: 持てる作品は 20 点まで。消せばまた出せる", async () => {
  const cookie = await w.member();
  for (let i = 0; i < 20; i++) {
    expect((await post(cookie, { ...poem, title: `作品${i}` }, NOW + i)).status, String(i)).toBe(201);
    w.d1.db.exec("DELETE FROM actions");
  }
  const r = await post(cookie, { ...poem, title: "21 点め" }, NOW + 30);
  expect([r.status, r.body]).toEqual([400, { error: "作品は 20 点まで" }]);
  w.d1.db.exec("DELETE FROM works WHERE title = '作品0'");
  expect((await post(cookie, { ...poem, title: "21 点め" }, NOW + 40)).status).toBe(201);
});
