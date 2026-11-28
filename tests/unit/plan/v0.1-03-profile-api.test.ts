// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// GET /api/profile (なければ作る) と POST /api/agree (規約の今の版に同意する)。名前は持たず、画面に出るのは自動の呼び名だけ。
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { NICK_ADJ, NICK_ANIMALS } from "../../../src/nickname";
import { TERMS_VERSION } from "../../../src/terms";
import { world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});

test("AC-1: GET profile は初めてなら作り、同意はまだ (0)。自動の呼び名を返し、利用者 ID を出さない", async () => {
  expect(TERMS_VERSION).toBeGreaterThanOrEqual(1);
  const cookie = await w.signUp();
  const a = await w.call("GET", "profile", { cookie });
  expect(a.status).toBe(200);
  const nickname = a.body.nickname as string;
  expect(NICK_ADJ.some((x) => NICK_ANIMALS.some((y) => nickname === x + y))).toBe(true);
  expect(a.body).toEqual({ agreedVersion: 0, termsVersion: TERMS_VERSION, nickname });
  expect((await w.call("GET", "profile", { cookie })).body.nickname).toBe(nickname);
  expect(a.text).not.toMatch(/user_?id|"id"/i);
});

test("AC-2: POST agree は今の版だけを受け付ける。ほかの版・形の違いは 400", async () => {
  const cookie = await w.signUp();
  for (const body of [{ version: TERMS_VERSION + 1 }, { version: 0 }, { version: "1" }, {}])
    expect((await w.call("POST", "agree", { cookie, body })).status).toBe(400);
  expect((await w.call("POST", "agree", { cookie, body: { version: TERMS_VERSION } })).body).toEqual({
    ok: true,
  });
  expect((await w.call("GET", "profile", { cookie })).body.agreedVersion).toBe(TERMS_VERSION);
});

test("AC-3: GET profile の前に agree しても、プロフィールを作ってから同意する", async () => {
  const cookie = await w.signUp();
  expect((await w.call("POST", "agree", { cookie, body: { version: TERMS_VERSION } })).status).toBe(200);
  expect((await w.call("GET", "profile", { cookie })).body.agreedVersion).toBe(TERMS_VERSION);
});

test("AC-4: ログインしていなければ 401", async () => {
  expect((await w.call("GET", "profile")).status).toBe(401);
  expect((await w.call("POST", "agree", { body: { version: TERMS_VERSION } })).status).toBe(401);
});
