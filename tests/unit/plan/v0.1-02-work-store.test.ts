// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 作品と届け先の Store 関数。体験の核:「自分が 1 つ見て返すと、自分のが 1 人に回る」。作者の利用者 ID は返さない。
import { expect, test } from "vitest";
import { Store } from "../../../src/worker/db";
import { fakeEnv } from "../fake-d1";

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const KEY = { publicKey: new Uint8Array([1]), counter: 0, transports: [] };

async function setup(users = ["ua", "ub", "uc", "ud", "ue"]) {
  const { d1, env } = fakeEnv();
  const s = new Store(env);
  for (const u of users) {
    await s.createUserWithPasskey(u, `cred-${u}`, KEY, NOW);
    await s.ensureProfile(u, NOW);
  }
  return { d1, s };
}

const text = (id: string, title = "冬の朝") => ({
  id,
  kind: "text" as const,
  title,
  text: "窓の結露に",
  url: null,
  photo: null,
  photoType: null,
});

test("AC-1: next は自分の作品を返さない。届いた作品には作者の呼び名がつき、利用者 ID はない", async () => {
  const { s } = await setup();
  await s.addWork("ua", text("w1"), NOW);
  expect(await s.next("ua", NOW)).toBeNull();
  const w = await s.next("ub", NOW);
  const nick = (await s.getProfile("ua"))?.nickname;
  expect(w).toEqual({
    id: "w1",
    kind: "text",
    title: "冬の朝",
    text: "窓の結露に",
    url: null,
    by: nick,
    createdAt: NOW,
  });
  expect(JSON.stringify(w)).not.toContain("ua");
});

test("AC-2: 返すまでは同じ作品が届く。返したら次へ進み、同じ作品は 2 回届かない", async () => {
  const { s } = await setup();
  await s.addWork("ua", text("w1"), NOW);
  await s.addWork("uc", text("w2"), NOW + 1);
  expect((await s.next("ub", NOW))?.id).toBe("w1");
  expect((await s.next("ub", NOW + 5))?.id).toBe("w1");
  expect(await s.react("ub", "w2", "👏", NOW)).toBe(false);
  expect(await s.react("ub", "w1", "👏", NOW)).toBe(true);
  expect(await s.react("ub", "w1", "✨", NOW)).toBe(false);
  expect((await s.next("ub", NOW))?.id).toBe("w2");
  expect(await s.react("ub", "w2", "💛", NOW)).toBe(true);
  expect(await s.next("ub", NOW)).toBeNull();
});

test("AC-3: まだ誰にも届いていない作品が先。届いた数が同じなら古い順", async () => {
  const { s } = await setup();
  await s.addWork("ua", text("w1"), NOW);
  await s.addWork("ub", text("w2"), NOW + 1);
  expect((await s.next("uc", NOW))?.id).toBe("w1");
  await s.react("uc", "w1", "👏", NOW);
  expect((await s.next("ud", NOW))?.id).toBe("w2");
});

test("AC-4: 1 つ返した人の作品は、返していない人の作品より先に回る", async () => {
  const { s } = await setup(["ua", "ub", "uc", "ud", "ue", "uf"]);
  await s.addWork("ua", text("w1"), NOW);
  await s.addWork("ub", text("w2"), NOW + 1);
  // ua と ub の作品は 1 人ずつに届いた
  expect((await s.next("uc", NOW))?.id).toBe("w1");
  await s.react("uc", "w1", "👏", NOW);
  expect((await s.next("ud", NOW))?.id).toBe("w2");
  await s.react("ud", "w2", "👏", NOW);
  // どちらもまだ返していない: 届いた数が同じなので古い w1
  expect((await s.next("uf", NOW))?.id).toBe("w1");
  // ub だけが、届いた作品に返す
  expect((await s.next("ub", NOW))?.id).toBe("w1");
  await s.react("ub", "w1", "✨", NOW);
  // ub は 1 つ返して 1 つ届いた (0)、ua は 0 返して 3 つ届いた (-3)
  expect((await s.next("ue", NOW))?.id).toBe("w2");
});

test("AC-5: mine は自分の作品だけを新しい順に、届いた人数 (返した人の数) と絵文字ごとの数で返す。誰が返したかは出さない", async () => {
  const { s } = await setup();
  await s.addWork("ua", text("w1"), NOW);
  await s.addWork("ua", text("w2", "夕方の川"), NOW + 1);
  // uc → w1、ud → w2 (まだ届いていない方)、ue → w1 (同じ数なら古い方)
  for (const [u, id, e] of [
    ["uc", "w1", "💛"],
    ["ud", "w2", "💛"],
    ["ue", "w1", "🌱"],
  ] as const) {
    expect((await s.next(u, NOW))?.id).toBe(id);
    await s.react(u, id, e, NOW);
  }
  await s.next("ub", NOW); // 返していない届け先は数えない
  expect(await s.mine("ua")).toEqual([
    {
      id: "w2",
      kind: "text",
      title: "夕方の川",
      reached: 1,
      reactions: { "👏": 0, "✨": 0, "💛": 1, "🌱": 0 },
      createdAt: NOW + 1,
    },
    {
      id: "w1",
      kind: "text",
      title: "冬の朝",
      reached: 2,
      reactions: { "👏": 0, "✨": 0, "💛": 1, "🌱": 1 },
      createdAt: NOW,
    },
  ]);
  expect(await s.mine("ub")).toEqual([]);
});

test("AC-6: 返さずに 24 時間たった届け先は sweep で外れ、ほかの人に回る。返したものは残る", async () => {
  const { d1, s } = await setup();
  await s.addWork("ua", text("w1"), NOW);
  expect((await s.next("ub", NOW))?.id).toBe("w1");
  await s.recordAction("ub", "post", NOW);
  await s.sweep(NOW + 24 * HOUR);
  expect(d1.rows("SELECT * FROM deliveries")).toEqual([]);
  expect(await s.countActions("ub", "post", 0)).toBe(0);
  expect((await s.next("uc", NOW + 24 * HOUR))?.id).toBe("w1");
  await s.react("uc", "w1", "👏", NOW + 24 * HOUR);
  await s.sweep(NOW + 72 * HOUR);
  expect(d1.rows("SELECT count(*) AS n FROM deliveries")).toEqual([{ n: 1 }]);
});

test("AC-7: deleteWork は持ち主だけ。消すと届け先と通報も消える", async () => {
  const { d1, s } = await setup();
  await s.addWork("ua", text("w1"), NOW);
  await s.next("ub", NOW);
  await s.report("ub", "w1", NOW);
  expect(await s.deleteWork("ub", "w1")).toBe(false);
  expect(await s.deleteWork("ua", "w1")).toBe(true);
  for (const t of ["works", "deliveries", "reports"]) expect(d1.rows(`SELECT * FROM ${t}`), t).toEqual([]);
  expect(await s.deleteWork("ua", "w1")).toBe(false);
});

test("AC-8: 通報できるのは届いた作品だけ。通報したら次が届き、3 人の通報で誰にも届かなくなる", async () => {
  const { s } = await setup();
  await s.addWork("ua", text("w1"), NOW);
  await s.addWork("ua", text("w2"), NOW + 1);
  expect(await s.report("ub", "w1", NOW)).toBe(false);
  expect(await s.report("ua", "w1", NOW)).toBe(false);
  for (const u of ["ub", "uc", "ud"]) {
    expect((await s.next(u, NOW))?.id).toBe("w1");
    expect(await s.report(u, "w1", NOW)).toBe(true);
    expect((await s.next(u, NOW))?.id).toBe("w2");
  }
  expect((await s.next("ue", NOW))?.id).toBe("w2");
});

test("AC-9: 写真は作者と、その作品が届いた人だけが読める", async () => {
  const { s } = await setup();
  const photo = new Uint8Array([0xff, 0xd8, 1]);
  await s.addWork(
    "ua",
    { id: "w1", kind: "image", title: "夕方の川", text: null, url: null, photo, photoType: "image/jpeg" },
    NOW,
  );
  expect(await s.workPhoto("ub", "w1")).toBeNull();
  await s.next("ub", NOW);
  expect(await s.workPhoto("ub", "w1")).toEqual({ photo, photoType: "image/jpeg" });
  expect(await s.workPhoto("ua", "w1")).toEqual({ photo, photoType: "image/jpeg" });
  expect(await s.workPhoto("uc", "w1")).toBeNull();
  expect(await s.countWorks("ua")).toBe(1);
});
