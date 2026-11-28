// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 雛形から来た服とコーデをサーバーから片付ける。持たないものは表ごと消す (持つものを最小に)。写真の検査 (photo.ts) は絵の作品で使うので残す。
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { ROUTES } from "../../../src/worker/api";
import { fakeEnv } from "../fake-d1";

test("AC-1: 服・コーデ・書き出しの API はもうない。作品の API はある", () => {
  const keys = [...ROUTES.keys()];
  expect(keys.filter((k) => /clothes|outfits|export/.test(k))).toEqual([]);
  for (const k of [
    "GET profile",
    "POST agree",
    "POST works",
    "GET works",
    "DELETE works/:id",
    "GET works/:id/photo",
    "GET gallery",
    "POST gallery/:id/react",
    "POST gallery/:id/report",
  ])
    expect(keys, k).toContain(k);
});

test("AC-2: 服とコーデの表は migrations/0003_drop_clothes.sql で消える", () => {
  const { d1 } = fakeEnv();
  const tables = (d1.rows("SELECT name FROM sqlite_master WHERE type = 'table'") as { name: string }[]).map(
    (t) => t.name,
  );
  for (const t of ["clothes", "outfits", "outfit_items"]) expect(tables, t).not.toContain(t);
  for (const t of ["users", "passkeys", "logins", "works", "deliveries", "profiles"])
    expect(tables, t).toContain(t);
  expect(existsSync("migrations/0003_drop_clothes.sql")).toBe(true);
});

test("AC-3: db.ts に服とコーデの関数がない。写真の検査は残る", () => {
  expect(existsSync("src/worker/photo.ts")).toBe(true);
  expect(readFileSync("src/worker/db.ts", "utf8")).not.toMatch(/clothes|outfit|warmth/i);
  expect(readFileSync("src/worker/api.ts", "utf8")).not.toMatch(/clothes|outfit|warmth/);
});

test("AC-4: DATA.md に服・コーデの行と、天気の数字が残っていない", () => {
  const data = readFileSync("DATA.md", "utf8");
  for (const word of ["`clothes`", "`outfits`", "`outfit_items`", "気温", "湿度"])
    expect(data, word).not.toContain(word);
});
