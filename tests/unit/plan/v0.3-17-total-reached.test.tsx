// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 「自分の作品」の上に、全部の作品で合わせて何人に届いたかを出す (また作りたくなる数)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { MINE, render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

async function mine() {
  const el = await render();
  await tab(el, "自分の作品");
  return section(el, "自分の作品") as HTMLElement;
}

test("AC-1: 合わせて何人に届いたか (3 + 5 + 0 = 8)。一覧より上", async () => {
  const s = await mine();
  const total = s.querySelector('[data-testid="total"]') as Element;
  expect(total.textContent).toBe("合わせて 8 人に届いた");
  const list = s.querySelector('ul[aria-label="作品"]') as Element;
  expect(total.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("AC-2: まだ誰にも届いていなければ「まだ誰にも届いていません」", async () => {
  w.routes.works = () => [200, { works: [{ ...MINE[2] }] }];
  const s = await mine();
  expect(s.querySelector('[data-testid="total"]')?.textContent).toBe("まだ誰にも届いていません");
});

test("AC-3: 作品がなければ合計は出さない", async () => {
  w.routes.works = () => [200, { works: [] }];
  const s = await mine();
  expect(s.querySelector('[data-testid="total"]')).toBeNull();
});
