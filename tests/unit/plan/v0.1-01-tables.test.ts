// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 必ず一人に届くの表 (migrations/0002_works.sql) と、利用者ごとのプロフィール (同意した規約の版と自動の呼び名だけ。名前は持たない)。
// 持ち主の許可 (2026-11-28): 作品・届け先・絵文字の反応を D1 に置く。作者の利用者 ID は出さない。誰が反応したかは作者にも出さない。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { NICK_ADJ, NICK_ANIMALS, makeNickname } from "../../../src/nickname";
import { Store } from "../../../src/worker/db";
import { fakeEnv } from "../fake-d1";

const NOW = 1_800_000_000_000;
const KEY = { publicKey: new Uint8Array([1]), counter: 0, transports: [] };

async function setup(foreignKeys = true) {
  const { d1, env } = fakeEnv(foreignKeys);
  const s = new Store(env);
  for (const u of ["ua", "ub"]) await s.createUserWithPasskey(u, `cred-${u}`, KEY, NOW);
  return { d1, s };
}

const cols = (d1: ReturnType<typeof fakeEnv>["d1"], t: string) =>
  (d1.rows(`PRAGMA table_info(${t})`) as { name: string }[]).map((c) => c.name).sort();

const work = (id: string, user: string) =>
  `INSERT INTO works VALUES ('${id}', '${user}', 'text', '冬の朝', '窓の結露に', NULL, NULL, NULL, 0, ${NOW})`;

test("AC-1: 表 profiles・works・deliveries・reports・actions がこの欄で作られる", async () => {
  const { d1 } = await setup();
  expect(cols(d1, "profiles")).toEqual(["agreed_version", "created_at", "nickname", "user_id"]);
  expect(cols(d1, "works")).toEqual(
    ["created_at", "hidden", "id", "kind", "photo", "photo_type", "text", "title", "url", "user_id"].sort(),
  );
  expect(cols(d1, "deliveries")).toEqual(["created_at", "emoji", "reacted_at", "viewer_id", "work_id"]);
  expect(cols(d1, "reports")).toEqual(["created_at", "user_id", "work_id"]);
  expect(cols(d1, "actions")).toEqual(["action", "created_at", "user_id"]);
});

test("AC-2: 同じ作品は同じ人に 2 回届かない (表の決まり)。kind と emoji は決まったものだけ", async () => {
  const { d1 } = await setup();
  d1.db.exec(work("w1", "ua"));
  d1.db.exec(`INSERT INTO deliveries VALUES ('w1', 'ub', NULL, ${NOW}, NULL)`);
  expect(() => d1.db.exec(`INSERT INTO deliveries VALUES ('w1', 'ub', NULL, ${NOW}, NULL)`)).toThrow();
  expect(() => d1.db.exec(`INSERT INTO deliveries VALUES ('w1', 'ua', '😡', ${NOW}, ${NOW})`)).toThrow();
  for (const e of ["👏", "✨", "💛", "🌱"]) {
    d1.db.exec(`DELETE FROM deliveries`);
    d1.db.exec(`INSERT INTO deliveries VALUES ('w1', 'ub', '${e}', ${NOW}, ${NOW})`);
  }
  expect(() =>
    d1.db.exec(`INSERT INTO works VALUES ('w2', 'ua', 'video', '題', NULL, NULL, NULL, NULL, 0, ${NOW})`),
  ).toThrow();
});

test("AC-3: ensureProfile は 1 回目に呼び名つきで作り、2 回目は同じものを返す。agree は同意した版を書く", async () => {
  const { s } = await setup();
  const p = await s.ensureProfile("ua", NOW);
  expect(p.agreedVersion).toBe(0);
  expect(NICK_ADJ.some((a) => NICK_ANIMALS.some((n) => p.nickname === a + n))).toBe(true);
  expect(await s.agree("ua", 2)).toBe(true);
  expect(await s.ensureProfile("ua", NOW)).toEqual({ agreedVersion: 2, nickname: p.nickname });
  expect(await s.getProfile("ub")).toBeNull();
  expect(await s.agree("ub", 2)).toBe(false);
});

test("AC-4: makeNickname は形容と動物を 1 つずつつなぐ。8 つずつあり、個人を思わせる言葉を使わない", () => {
  expect(NICK_ADJ).toHaveLength(8);
  expect(NICK_ANIMALS).toHaveLength(8);
  expect(makeNickname(() => 0)).toBe(`${NICK_ADJ[0]}${NICK_ANIMALS[0]}`);
  expect(makeNickname(() => 0.999)).toBe(`${NICK_ADJ[7]}${NICK_ANIMALS[7]}`);
  for (const w of [...NICK_ADJ, ...NICK_ANIMALS]) expect(w).not.toMatch(/[A-Za-z0-9@]/);
});

test("AC-5: アカウントを消すと、その人の行は新しい表からも全部消える (外部キーに頼らない)。その人の作品への届け先と反応も消える", async () => {
  const { d1, s } = await setup(false);
  await s.ensureProfile("ua", NOW);
  await s.ensureProfile("ub", NOW);
  d1.db.exec(work("w1", "ua"));
  d1.db.exec(work("w2", "ub"));
  d1.db.exec(
    `INSERT INTO deliveries VALUES ('w1', 'ub', '👏', ${NOW}, ${NOW}), ('w2', 'ua', '✨', ${NOW}, ${NOW})`,
  );
  d1.db.exec(`INSERT INTO reports VALUES ('w1', 'ub', ${NOW}), ('w2', 'ua', ${NOW})`);
  d1.db.exec(`INSERT INTO actions VALUES ('ua', 'post', ${NOW}), ('ub', 'post', ${NOW})`);
  await s.deleteUser("ua");
  for (const t of ["profiles", "works", "deliveries", "reports", "actions"]) {
    const json = JSON.stringify(d1.rows(`SELECT * FROM ${t}`));
    expect(json, t).not.toContain('"ua"');
    expect(json, t).not.toContain('"w1"');
  }
  expect(d1.rows("SELECT id FROM works")).toEqual([{ id: "w2" }]);
});

test("AC-6: DATA.md に新しい表と消え方が書かれ、IP を持たないことが書かれている", () => {
  const data = readFileSync("DATA.md", "utf8");
  for (const t of ["profiles", "works", "deliveries", "reports", "actions"])
    expect(data, t).toContain(`\`${t}\``);
  expect(data).toContain("同意した規約の版");
  expect(data).toContain("自動の呼び名");
  expect(data).toContain("誰が反応したかは、作者にも出さない");
  expect(data).toContain("消すと、届け先と反応も消える");
  expect(data).toContain("IP アドレス");
});
