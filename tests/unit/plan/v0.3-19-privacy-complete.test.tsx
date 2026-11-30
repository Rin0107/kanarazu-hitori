// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// プライバシーポリシーの「集めるもの」「残す期間」を DATA.md の表と合わせる (評価 1: ポリシーの元の表と実際に持つものが合わない)。
// 通報と送った回数の記録 (24 時間で消える) も集めている。返さずに 24 時間たった届け先は外れる。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, dialog, render, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
  w.routes.me = () => [401, { error: "ログインしていない" }];
});
afterEach(teardown);

async function privacy() {
  const el = await render();
  await click(button(el, "プライバシーポリシー"));
  return dialog("プライバシーポリシー") as HTMLElement;
}

test("AC-1: 集めるものに、通報と送った回数の記録がある", async () => {
  const d = await privacy();
  const items = [...d.querySelectorAll("li")].map((li) => li.textContent?.trim());
  expect(items).toContain("通報した作品と、その時刻");
  expect(items).toContain("送った回数の記録 (送りすぎを止めるため。24 時間で消えます)");
});

test("AC-2: 残す期間に、返さなかった届け先が 24 時間で外れることがある", async () => {
  const d = await privacy();
  expect(d.textContent).toContain(
    "返さずに 24 時間たった作品は、あなたの「届いた」から外れ、ほかの人に回ります。",
  );
});
