// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// GET /api/works (自分の作品ごとに、届いた人数と絵文字ごとの数) と DELETE /api/works/:id (消す)。体験の核 3。
// 誰が反応したかは作者にも出さない。返さずに 24 時間たった届け先は、どの道を呼んでも片付く (sweep)。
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

test("AC-1: 自分の作品を新しい順に、届いた人数と 4 つの絵文字の数で返す。誰が返したかは出さない", async () => {
  const me = await w.member();
  const v1 = await w.member();
  const v2 = await w.member();
  const old = await w.post(me, "冬の朝", "窓の結露に", NOW);
  const neu = await w.post(me, "夕方の川", "水面", NOW + 1);
  expect((await w.next(v1))?.id).toBe(old);
  await w.react(v1, old, "💛");
  expect((await w.next(v2))?.id).toBe(neu);
  await w.react(v2, neu, "✨");
  expect((await w.next(v2))?.id).toBe(old);
  await w.react(v2, old, "💛");
  const r = await w.call("GET", "works", { cookie: me });
  expect(r.body).toEqual({
    works: [
      {
        id: neu,
        kind: "text",
        title: "夕方の川",
        reached: 1,
        reactions: { "👏": 0, "✨": 1, "💛": 0, "🌱": 0 },
        createdAt: NOW + 1,
      },
      {
        id: old,
        kind: "text",
        title: "冬の朝",
        reached: 2,
        reactions: { "👏": 0, "✨": 0, "💛": 2, "🌱": 0 },
        createdAt: NOW,
      },
    ],
  });
  const users = w.d1.rows("SELECT id FROM users") as { id: string }[];
  for (const u of users) expect(r.text).not.toContain(u.id);
  expect((await w.call("GET", "works", { cookie: v1 })).body).toEqual({ works: [] });
});

test("AC-2: DELETE works/:id で消える。届け先と反応も消え、もう誰にも届かない", async () => {
  const me = await w.member();
  const v = await w.member();
  const id = await w.post(me);
  await w.next(v);
  expect((await w.call("DELETE", `works/${id}`, { cookie: me })).body).toEqual({ ok: true });
  expect(w.d1.rows("SELECT * FROM works")).toEqual([]);
  expect(w.d1.rows("SELECT * FROM deliveries")).toEqual([]);
  expect(await w.next(v)).toBeNull();
  expect((await w.call("DELETE", `works/${id}`, { cookie: me })).status).toBe(404);
});

test("AC-3: Spec_OwnerOnly: ほかの人の作品は消せない (404)。自分の一覧にも出ない", async () => {
  const me = await w.member();
  const other = await w.member();
  const id = await w.post(me);
  await w.next(other);
  expect((await w.call("DELETE", `works/${id}`, { cookie: other })).status).toBe(404);
  expect((await w.call("GET", "works", { cookie: other })).body).toEqual({ works: [] });
  expect(w.d1.rows("SELECT count(*) AS n FROM works")).toEqual([{ n: 1 }]);
});

test("AC-4: 返さずに 24 時間たった届け先は、次にどの道を呼んでも外れ、ほかの人に回る", async () => {
  const me = await w.member();
  const lazy = await w.member();
  const next = await w.member();
  const id = await w.post(me);
  expect((await w.next(lazy))?.id).toBe(id);
  await w.call("GET", "profile", { cookie: me, now: NOW + 24 * HOUR });
  expect(w.d1.rows("SELECT * FROM deliveries")).toEqual([]);
  expect((await w.next(next, NOW + 24 * HOUR))?.id).toBe(id);
});

test("AC-5: ログインしていなければ 401", async () => {
  expect((await w.call("GET", "works")).status).toBe(401);
  expect((await w.call("DELETE", "works/abc")).status).toBe(401);
});

test("AC-6: 交換が一巡する: 2 人が出し、互いに届いた作品へ絵文字を返すと、それぞれの「自分の作品」に 1 人と絵文字が出る", async () => {
  const a = await w.member();
  const b = await w.member();
  const wa = await w.post(a, "冬の朝", "窓の結露に", NOW);
  const wb = await w.post(b, "夕方の川", "水面", NOW + 1);
  expect((await w.next(a))?.id).toBe(wb);
  expect((await w.react(a, wb, "🌱")).body).toEqual({ ok: true });
  expect((await w.next(b))?.id).toBe(wa);
  expect((await w.react(b, wa, "💛")).body).toEqual({ ok: true });
  const mine = async (cookie: string) =>
    ((await w.call("GET", "works", { cookie })).body.works as { reached: number; reactions: object }[])[0];
  expect(await mine(a)).toMatchObject({ reached: 1, reactions: { "👏": 0, "✨": 0, "💛": 1, "🌱": 0 } });
  expect(await mine(b)).toMatchObject({ reached: 1, reactions: { "👏": 0, "✨": 0, "💛": 0, "🌱": 1 } });
});
