// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// POST /api/works の絵の作品 (kind: "image")。写真は端末で縮めて Exif を消したものだけ。サーバーは雛形の checkPhoto (src/worker/photo.ts) で検査する。
// GET /api/works/:id/photo は作者には返し、ほかの人には 404 (届いた人に返すのは次の task の GET /api/gallery のあと)。
// 2026-11-29: v0.2 の #9 は「届いた人も読める」を GET /api/gallery に頼って確かめていて、その道が別の task だったので通らなかった。ここではそれを外した
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { route } from "../../../src/worker/index";
import { NOW, ORIGIN, world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});

const b64 = (b: number[]) => btoa(String.fromCharCode(...b));
// 量子化表 (DQT) のあとに画像の本体 (SOS) が来る、付け足しの情報のない JPEG
const JPEG = [0xff, 0xd8, 0xff, 0xdb, 0x00, 0x04, 0x00, 0x00, 0xff, 0xda, 0x00, 0x02, 0x11, 0x22];
// 撮った場所などが入る APP1 (Exif) を持つ JPEG
const EXIF = [0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0x45, 0x78, 0xff, 0xda, 0x00, 0x02];
const pic = { kind: "image", title: "夕方の川", photo: b64(JPEG) };
const post = (cookie: string, body: unknown, now = NOW) => w.call("POST", "works", { cookie, now, body });

async function read(id: string, cookie?: string) {
  const headers: Record<string, string> = { Origin: ORIGIN };
  if (cookie !== undefined) headers.Cookie = cookie;
  const res = await route(new Request(`${ORIGIN}/api/works/${id}/photo`, { headers }), w.env, NOW);
  return {
    status: res.status,
    type: res.headers.get("Content-Type"),
    cache: res.headers.get("Cache-Control"),
    bytes: [...new Uint8Array(await res.arrayBuffer())],
  };
}

test("AC-1: 絵の作品は 201。写真と種類が保存され、文章と URL は持たない", async () => {
  const cookie = await w.member();
  const r = await post(cookie, pic);
  expect(r.status).toBe(201);
  const rows = w.d1.rows("SELECT kind, title, text, url, photo_type, length(photo) AS n FROM works");
  expect(rows).toEqual([
    { kind: "image", title: "夕方の川", text: null, url: null, photo_type: "image/jpeg", n: JPEG.length },
  ]);
});

test("AC-2: Exif の残る写真・写真でないもの・大きすぎるもの・base64 でないもの・写真なしは 400。残らない", async () => {
  const cookie = await w.member();
  const exif = await post(cookie, { ...pic, photo: b64(EXIF) });
  expect([exif.status, exif.body]).toEqual([400, { error: "Exif・XMP (撮った場所など) が残っている" }]);
  const png = await post(cookie, { ...pic, photo: b64([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]) });
  expect([png.status, png.body]).toEqual([400, { error: "WebP か JPEG だけ" }]);
  for (const photo of ["A".repeat(409_604), "こんにちは", ""])
    expect((await post(cookie, { ...pic, photo })).status).toBe(400);
  expect((await post(cookie, { kind: "image", title: "写真なし" })).status).toBe(400);
  expect(w.d1.rows("SELECT id FROM works")).toEqual([]);
});

test("AC-3: 絵の作品の題も、個人が分かること・空・21 字以上は 400", async () => {
  const cookie = await w.member();
  const r = await post(cookie, { ...pic, title: "taro@example.com の絵" });
  expect([r.status, r.body]).toEqual([400, { error: "個人が分かることは書けません (メールアドレス)" }]);
  expect((await post(cookie, { ...pic, title: "  " })).status).toBe(400);
  expect((await post(cookie, { ...pic, title: "あ".repeat(21) })).status).toBe(400);
  expect(w.d1.rows("SELECT id FROM works")).toEqual([]);
});

test("AC-4: 写真は作者に、Content-Type と Cache-Control: private, no-store つきで返す。ほかの人は 404、ログインなしは 401", async () => {
  const author = await w.member();
  const other = await w.member();
  const id = (await post(author, pic)).body.id as string;
  expect(await read(id, author)).toEqual({
    status: 200,
    type: "image/jpeg",
    cache: "private, no-store",
    bytes: JPEG,
  });
  expect((await read(id, other)).status).toBe(404);
  expect((await read("nothing", author)).status).toBe(404);
  expect((await read(id)).status).toBe(401);
});

test("AC-5: 文章の作品の写真の道は 404 (写真を持たない)", async () => {
  const author = await w.member();
  const id = await w.post(author);
  expect((await read(id, author)).status).toBe(404);
});
