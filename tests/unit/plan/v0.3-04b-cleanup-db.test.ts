// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 雛形から来た服とコーデの表と、db.ts の関数を片付ける (道は前の task で外した)。持たないものは表ごと消す (持つものを最小に)。
// 写真の検査 (photo.ts) は絵の作品で使うので残す。
import { existsSync, readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { fakeEnv } from "../fake-d1";
import { world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});

test("AC-1: 服とコーデの表は migrations/0003_drop_clothes.sql で消える。ほかの表は残る", () => {
  const { d1 } = fakeEnv();
  const tables = (d1.rows("SELECT name FROM sqlite_master WHERE type = 'table'") as { name: string }[]).map(
    (t) => t.name,
  );
  for (const t of ["clothes", "outfits", "outfit_items"]) expect(tables, t).not.toContain(t);
  for (const t of ["users", "passkeys", "logins", "works", "deliveries", "profiles", "reports", "actions"])
    expect(tables, t).toContain(t);
  expect(existsSync("migrations/0003_drop_clothes.sql")).toBe(true);
});

test("AC-2: db.ts に服とコーデが残っていない。写真の検査は残る", () => {
  expect(existsSync("src/worker/photo.ts")).toBe(true);
  expect(readFileSync("src/worker/db.ts", "utf8")).not.toMatch(/clothes|outfit|warmth/i);
});

test("AC-3: 表を消したあとも、アカウントを削除すると全部消える (消した表を触らない)", async () => {
  const me = await w.member();
  const other = await w.member();
  await w.post(me);
  await w.post(other, "夕方の川", "水面");
  await w.next(me);
  const r = await w.call("DELETE", "account", { cookie: me });
  expect(r.status).toBe(200);
  expect(w.d1.rows("SELECT count(*) AS n FROM users")).toEqual([{ n: 1 }]);
  expect(w.d1.rows("SELECT count(*) AS n FROM works")).toEqual([{ n: 1 }]);
  expect(w.d1.rows("SELECT count(*) AS n FROM deliveries")).toEqual([{ n: 0 }]);
  expect(w.d1.rows("SELECT count(*) AS n FROM profiles")).toEqual([{ n: 1 }]);
});

test("AC-4: DATA.md と設計書に、服・コーデ・天気・書き出しが残っていない", () => {
  const data = readFileSync("DATA.md", "utf8");
  for (const word of ["`clothes`", "`outfits`", "`outfit_items`", "服", "コーデ", "気温", "湿度", "書き出"])
    expect(data, word).not.toContain(word);
  const arch = readFileSync("docs/architecture.md", "utf8");
  for (const word of ["/api/clothes", "/api/outfits", "/api/export"]) expect(arch, word).not.toContain(word);
});
