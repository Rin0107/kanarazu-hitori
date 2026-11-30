// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 雛形から来た天気・おすすめ・端末の保存を画面の側から片付ける。外への通信もしない。写真の縮小 (shrink.ts) は絵の作品で使うので残す。
// 2026-11-29: v0.2 の #26 は仕様のフォルダのファイルも消すことになっていて、guard が Bash での削除を止めて通らなかった。
// その Z3 のファイルはコードとつながっていない (単独の証明) ので残し、ここでは見ない
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";

test("AC-1: 天気・おすすめ・端末の保存のコードとテストはない。写真の縮小は残る", () => {
  for (const f of [
    "src/weather.ts",
    "src/recommend.ts",
    "src/storage.ts",
    "tests/unit/weather.test.ts",
    "tests/unit/recommend.test.ts",
    "tests/unit/storage.test.ts",
  ])
    expect(existsSync(f), f).toBe(false);
  expect(existsSync("src/shrink.ts")).toBe(true);
});

test("AC-2: 画面のコードとサーバーを呼ぶ関数に、天気・服・コーデ・localStorage が残っていない", () => {
  const files = readdirSync("src", { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.tsx?$/.test(d.name) && !d.parentPath.includes("worker"))
    .map((d) => `${d.parentPath}/${d.name}`);
  for (const f of files)
    expect(readFileSync(f, "utf8"), f).not.toMatch(
      /open-meteo|weather|clothes|outfit|warmth|localStorage|服/i,
    );
});

test("AC-3: DATA.md に天気の通信と端末の保存が残っていない。外への通信は「なし」", () => {
  const data = readFileSync("DATA.md", "utf8");
  for (const word of ["api.open-meteo.com", "kanarazu-hitori:city", "localStorage"])
    expect(data, word).not.toContain(word);
  expect(data).toMatch(/## 外への通信\s+なし/);
});

test("AC-4: 設計書に、天気・おすすめ・服の言葉が残っていない", () => {
  const arch = readFileSync("docs/architecture.md", "utf8");
  for (const word of [
    "recommend.ts",
    "weather.ts",
    "storage.ts",
    "おすすめ",
    "**服**",
    "**コーデ**",
    "似た日",
  ])
    expect(arch, word).not.toContain(word);
});
