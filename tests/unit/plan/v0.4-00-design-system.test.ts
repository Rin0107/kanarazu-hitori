// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 見本 (ideas_wakuwaku/00506-kanarazu-hitori/ui-mock.html の「案 B 展示室」) のデザインシステムを
// docs/design-system.md と src/style.css で仕上げる。見本にない画面 (ダイアログ・設定・失敗・空) も同じ調子で。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// 整形 (Prettier の空白・大文字小文字) で揺れないよう、空白を詰めて比べる
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");
const css = norm(readFileSync("src/style.css", "utf8"));
const md = readFileSync("docs/design-system.md", "utf8");
const block = (sel: string) => {
  const i = css.indexOf(norm(sel));
  expect(i, sel).toBeGreaterThanOrEqual(0);
  return css.slice(i, css.indexOf("}", i));
};

test("AC-1: design-system.md に雛形のコメント (<!--) が残っていない。見本の案 B の名前がある", () => {
  expect(md).not.toContain("<!--");
  expect(md).toContain("展示室");
});

test("AC-2: :root に展示室の色のトークン (見本の値)", () => {
  const root = block(":root {");
  for (const t of [
    "--room: #1a1a19",
    "--light: #3a3a38",
    "--text: #edebe6",
    "--sub: #cfcbc2",
    "--frame: #c9b48a",
    "--frame-in: #8e7a52",
    "--paper: #f3eee3",
    "--paper-ink: #2b2621",
    "--plate: #2a2a28",
    "--surface: #262624",
    "--line: #444",
    "--line-soft: #33332f",
  ])
    expect(root, t).toContain(norm(t));
});

test("AC-3: :root に字の段・余白の段・角のトークン。配色は暗い方だけ (color-scheme: dark)", () => {
  const root = block(":root {");
  for (const t of [
    "--fs-s:",
    "--fs-m:",
    "--fs-l:",
    "--sp-1:",
    "--sp-2:",
    "--sp-3:",
    "--r-btn: 10px",
    "--r-card: 14px",
  ])
    expect(root, t).toContain(norm(t));
  expect(root).toContain("color-scheme:dark");
  expect(root).not.toContain("lightdark");
});

test("AC-4: ダイアログはブラウザの既定の白 (Canvas) でなく、展示室の暗い地", () => {
  expect(css).not.toMatch(/:canvas(text)?[;}]/);
  const d = block(".dialog {");
  expect(d).toMatch(/background(-color)?:(var\(--room\)|#1a1a19)/);
  expect(d).toMatch(/[;{]color:(var\(--text\)|#edebe6)/);
});

test("AC-5: 危ない操作の字 (.danger) は暗い地で読める明るい赤 (#e8806f)", () => {
  expect(block(".danger {")).toMatch(/color:(var\(--danger\)|#e8806f)/);
  expect(block(":root {")).toContain("--danger:#e8806f");
});

test("AC-6: 動きは prefers-reduced-motion で止める。外のフォントを読まない", () => {
  expect(css).toContain("prefers-reduced-motion");
  expect(css).not.toContain("fonts.googleapis");
  expect(css).not.toContain("@import");
});

const PARTS = [
  ".room",
  ".frame",
  ".paper",
  ".plate",
  ".emo4",
  ".sent",
  ".works",
  ".work-row",
  ".thumb",
  ".dialog",
  ".settings",
  ".danger",
  ".tabs",
  ".notice",
  ".empty",
];

test("AC-7: 部品が design-system.md に書いてあり、style.css に規則がある", () => {
  for (const p of PARTS) {
    expect(md, p).toContain("`" + p);
    expect(css, p).toMatch(new RegExp(`\\${p}[,:.\\[{>]`));
  }
});

test("AC-8: 状態 (空・読み込み中・失敗・できた) と文言の節が埋まっている", () => {
  const states = md.slice(md.indexOf("## 状態"), md.indexOf("## 文言"));
  for (const s of ["空", "読み込み中", "失敗", "できた"])
    expect(states).toMatch(new RegExp(`${s}[^\\n]*\`\\.`));
  const words = md.slice(md.indexOf("## 文言"), md.indexOf("## アクセシビリティ"));
  expect(words).toContain("用語");
  expect(words).toContain("届いた");
});
