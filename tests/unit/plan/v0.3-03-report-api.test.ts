// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// POST /api/gallery/:id/report: 届いた作品を通報する (idea.md ## 守り: 通報・回数の上限)。
// 通報すると次の作品が届く。3 人の通報で誰にも届かなくなる。誰が通報したかは出さない。
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { NOW, world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});
const report = (cookie: string, id: string) => w.call("POST", `gallery/${id}/report`, { cookie });

test("AC-1: 届いた作品を通報すると {ok: true} で、次の作品が届く", async () => {
  const a = await w.member();
  const viewer = await w.member();
  const bad = await w.post(a, "宣伝");
  const good = await w.post(a, "冬の朝", "窓の結露に", NOW + 1);
  expect((await w.next(viewer))?.id).toBe(bad);
  expect((await report(viewer, bad)).body).toEqual({ ok: true });
  expect((await w.next(viewer))?.id).toBe(good);
});

test("AC-2: 届いていない作品・自分の作品・ない作品は 404", async () => {
  const a = await w.member();
  const viewer = await w.member();
  const id = await w.post(a);
  expect((await report(viewer, id)).status).toBe(404);
  expect((await report(a, id)).status).toBe(404);
  expect((await report(viewer, "nothing")).status).toBe(404);
});

test("AC-3: 3 人が通報すると、まだ届いていない人にも届かなくなる", async () => {
  const a = await w.member();
  const id = await w.post(a);
  for (let i = 0; i < 3; i++) {
    const v = await w.member();
    expect((await w.next(v))?.id).toBe(id);
    expect((await report(v, id)).status).toBe(200);
  }
  expect(await w.next(await w.member())).toBeNull();
});

test("AC-4: 規約に同意していなければ 403。1 時間に 30 回まで (429)", async () => {
  const a = await w.member();
  const id = await w.post(a);
  expect((await report(await w.signUp(), id)).status).toBe(403);
  const v = await w.member();
  await w.next(v);
  const uid = (w.d1.rows("SELECT viewer_id FROM deliveries") as { viewer_id: string }[])[0]?.viewer_id;
  for (let i = 0; i < 30; i++) w.d1.db.exec(`INSERT INTO actions VALUES ('${uid}', 'report', ${NOW - i})`);
  const r = await report(v, id);
  expect([r.status, r.body]).toEqual([429, { error: "少し待ってください" }]);
});
