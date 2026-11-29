// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// GET /api/gallery (届いた作品を 1 つ) と POST /api/gallery/:id/react (絵文字を 1 つ返す)。体験の核 1・2。
// 作者の利用者 ID は出さない。返すのは 👏 ✨ 💛 🌱 のどれか 1 つだけで、言葉は送れない。
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { route } from "../../../src/worker/index";
import { HOUR, NOW, ORIGIN, world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});

test("AC-1: 届いた作品は 7 つの欄だけ (id・kind・title・text・url・by・createdAt)。by は作者の呼び名で、利用者 ID は出さない", async () => {
  const author = await w.member();
  const viewer = await w.member();
  const id = await w.post(author);
  const nick = (await w.call("GET", "profile", { cookie: author })).body.nickname;
  const r = await w.call("GET", "gallery", { cookie: viewer });
  expect(r.status).toBe(200);
  expect(r.body).toEqual({
    work: {
      id,
      kind: "text",
      title: "冬の朝",
      text: "窓の結露に\n指で描いた猫",
      url: null,
      by: nick,
      createdAt: NOW,
    },
  });
  const users = w.d1.rows("SELECT id FROM users") as { id: string }[];
  for (const u of users) expect(r.text).not.toContain(u.id);
  expect((await w.call("GET", "gallery", { cookie: author })).body).toEqual({ work: null });
});

test("AC-2: 絵文字を返すと {ok: true}。次の作品が届き、返した作品はもう届かない", async () => {
  const a = await w.member();
  const b = await w.member();
  const viewer = await w.member();
  const w1 = await w.post(a, "一つめ");
  const w2 = await w.post(b, "二つめ", "本文", NOW + 1);
  expect((await w.next(viewer))?.id).toBe(w1);
  expect((await w.next(viewer))?.id).toBe(w1);
  expect((await w.react(viewer, w1, "✨")).body).toEqual({ ok: true });
  expect((await w.next(viewer))?.id).toBe(w2);
  expect((await w.react(viewer, w2, "🌱")).status).toBe(200);
  expect(await w.next(viewer)).toBeNull();
  expect(w.d1.rows("SELECT emoji FROM deliveries ORDER BY created_at, work_id")).toHaveLength(2);
});

test("AC-3: 決まった 4 つ以外・言葉・2 回目・届いていない作品は送れない (400・404)", async () => {
  const a = await w.member();
  const viewer = await w.member();
  const id = await w.post(a);
  const early = await w.react(viewer, id, "👏");
  expect([early.status, early.body]).toEqual([404, { error: "見つからない" }]);
  await w.next(viewer);
  for (const emoji of ["😡", "👏✨", "すてき", "", 1])
    expect((await w.react(viewer, id, emoji as string)).status, String(emoji)).toBe(400);
  const words = await w.call("POST", `gallery/${id}/react`, {
    cookie: viewer,
    body: { emoji: "👏", text: "下手" },
  });
  expect(words.status).toBe(400);
  expect((await w.react(viewer, id, "💛")).status).toBe(200);
  expect((await w.react(viewer, id, "👏")).status).toBe(404);
  expect(w.d1.rows("SELECT emoji FROM deliveries")).toEqual([{ emoji: "💛" }]);
});

test("AC-4: 規約に同意していなければ 403。ログインしていなければ 401", async () => {
  const a = await w.member();
  const id = await w.post(a);
  const viewer = await w.signUp();
  const g = await w.call("GET", "gallery", { cookie: viewer });
  expect([g.status, g.body]).toEqual([403, { error: "規約に同意していない" }]);
  expect((await w.react(viewer, id)).status).toBe(403);
  expect((await w.call("GET", "gallery")).status).toBe(401);
});

test("AC-5: 返す回数は 1 時間に 300 回まで (429)", async () => {
  const a = await w.member();
  const viewer = await w.member();
  const id = await w.post(a);
  await w.next(viewer);
  const uid = (w.d1.rows("SELECT viewer_id FROM deliveries") as { viewer_id: string }[])[0]?.viewer_id;
  for (let i = 0; i < 300; i++) w.d1.db.exec(`INSERT INTO actions VALUES ('${uid}', 'react', ${NOW - i})`);
  const r = await w.react(viewer, id);
  expect([r.status, r.body]).toEqual([429, { error: "少し待ってください" }]);
  expect((await w.react(viewer, id, "👏", NOW + HOUR)).status).toBe(200);
});

test("Spec_DeliveredOnly: 作品 (写真) を読めるのは作者と、その作品が届いた人だけ。自分の作品は自分に届かない", async () => {
  const JPEG = btoa(
    String.fromCharCode(0xff, 0xd8, 0xff, 0xdb, 0x00, 0x04, 0x00, 0x00, 0xff, 0xda, 0x00, 0x02),
  );
  const people: { cookie: string; work: string; uid: string }[] = [];
  for (let n = 0; n < 3; n++) {
    const cookie = await w.member();
    const r = await w.call("POST", "works", {
      cookie,
      now: NOW + n,
      body: { kind: "image", title: `絵${n}`, photo: JPEG },
    });
    const work = r.body.id as string;
    const uid = (w.d1.rows(`SELECT user_id FROM works WHERE id = '${work}'`) as { user_id: string }[])[0]
      ?.user_id as string;
    people.push({ cookie, work, uid });
  }
  for (const n of [0, 1, 2, 0]) {
    const p = people[n] as (typeof people)[number];
    const got = await w.next(p.cookie);
    expect(got?.id).not.toBe(p.work);
    if (got) await w.react(p.cookie, got.id as string, "👏");
  }
  await w.next((people[1] as (typeof people)[number]).cookie); // 返していない届け先も「届いた」に入る
  const delivered = w.d1.rows("SELECT work_id, viewer_id FROM deliveries") as {
    work_id: string;
    viewer_id: string;
  }[];
  for (const p of people)
    for (const q of people) {
      const may = p.uid === q.uid || delivered.some((d) => d.work_id === q.work && d.viewer_id === p.uid);
      const req = new Request(`${ORIGIN}/api/works/${q.work}/photo`, {
        headers: { Origin: ORIGIN, Cookie: p.cookie },
      });
      const res = await route(req, w.env, NOW);
      expect(res.status === 200, `${p.work} → ${q.work}`).toBe(may);
    }
});
