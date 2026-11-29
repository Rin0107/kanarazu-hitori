// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 雛形から来た服・コーデ・書き出しの道を API から外す (このアプリに服とコーデはない)。表と db.ts の片付けは次の task。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { ROUTES } from "../../../src/worker/api";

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

test("AC-2: api.ts に服とコーデの入力の形・定数が残っていない", () => {
  expect(readFileSync("src/worker/api.ts", "utf8")).not.toMatch(
    /clothes|outfit|warmth|Clothing|KINDS|DEFAULT_OUTFITS|toBase64/,
  );
});
