// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// ホーム画面に追加したときの名前と色 (展示室の暗い色)、下のタブが端末の切り欠きに重ならない。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("AC-1: manifest の名前は「必ず一人に届く」、短い名前は「一人に届く」、色は #1a1a19", () => {
  const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as Record<string, unknown>;
  expect(m.name).toBe("必ず一人に届く");
  expect(m.short_name).toBe("一人に届く");
  expect(m.background_color).toBe("#1a1a19");
  expect(m.theme_color).toBe("#1a1a19");
});

test("AC-2: index.html の title・apple-mobile-web-app-title は「必ず一人に届く」、theme-color は #1a1a19、status-bar-style は black", () => {
  const h = readFileSync("index.html", "utf8");
  expect(h).toContain("<title>必ず一人に届く</title>");
  expect(h).toContain('<meta name="apple-mobile-web-app-title" content="必ず一人に届く" />');
  expect(h).toContain('<meta name="theme-color" content="#1a1a19" />');
  expect(h).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="black" />');
});

test("AC-3: 下のタブ (.tabs) は env(safe-area-inset-bottom) の分だけ上げる。body は暗い背景に明るい文字", () => {
  const css = readFileSync("src/style.css", "utf8").replace(/\s+/g, " ");
  expect(css.match(/\.tabs\s*\{([^}]*)\}/)?.[1]).toMatch(/env\(safe-area-inset-bottom\)/);
  const body = css.match(/(^|\})\s*body\s*\{([^}]*)\}/)?.[2] ?? "";
  expect(body).toMatch(/background(-color)?:\s*#1a1a19/i);
  expect(body).toMatch(/color:\s*#edebe6/i);
});
