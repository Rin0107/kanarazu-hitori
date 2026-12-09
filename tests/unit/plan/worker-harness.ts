// 計画 v0.1 の受け入れテストが使う、Worker を通しで呼ぶ道具 (wk が sha256 で固定する。変えない)
// 2026-12-09 持ち主の決定でログインは Google だけ。signUp は Google の id_token (テストの鍵で署名) で入る。
// 使う側のテストに残る @simplewebauthn/server の vi.mock は、もう何にも効かない (Sw は形だけ受け取る)。
import type { Mock } from "vitest";
import { route, type Env } from "../../../src/worker/index";
import { fakeEnv } from "../fake-d1";
import { CLIENT_ID, JWK, mint } from "../google-key";

export const ORIGIN = "https://kanarazu.example.workers.dev";
export const NOW = 1_800_000_000_000;
export const MIN = 60_000;
export const HOUR = 3_600_000;

export interface Sw {
  verifyRegistrationResponse: Mock;
  verifyAuthenticationResponse: Mock;
}

export interface Opts {
  body?: unknown;
  cookie?: string;
  now?: number;
}

export function world(sw: Sw) {
  const f = fakeEnv();
  const env: Env = {
    ...f.env,
    ORIGIN,
    GOOGLE_CLIENT_ID: CLIENT_ID,
    ASSETS: { fetch: async () => new Response("asset") } as unknown as Fetcher,
  };
  void sw;
  let n = 0;
  const certs = async () => [JWK];

  async function call(method: string, path: string, o: Opts = {}) {
    const headers: Record<string, string> = { Origin: ORIGIN };
    if (o.cookie !== undefined) headers.Cookie = o.cookie;
    if (o.body !== undefined) headers["Content-Type"] = "application/json";
    const req = new Request(`${ORIGIN}/api/${path}`, {
      method,
      headers,
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
    });
    const res = await route(req, env, o.now ?? NOW, certs);
    const text = await res.text();
    return {
      status: res.status,
      text,
      body: (text === "" ? {} : JSON.parse(text)) as Record<string, unknown>,
    };
  }

  /** 登録してログインした Cookie を返す (まだ規約に同意していない)。 */
  async function signUp(): Promise<string> {
    const o = await call("POST", "auth/google/start");
    const q = new URL(o.body.url as string).searchParams;
    const idToken = await mint({ sub: `sub-${++n}`, nonce: q.get("nonce") }, {}, NOW);
    const req = new Request(`${ORIGIN}/api/auth/google/finish`, {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ state: q.get("state"), idToken }),
    });
    const res = await route(req, env, NOW, certs);
    return (res.headers.get("Set-Cookie") as string).split(";")[0] as string;
  }

  /** 登録して、今の版の規約に同意した Cookie を返す。 */
  async function member(): Promise<string> {
    const cookie = await signUp();
    const p = await call("GET", "profile", { cookie });
    await call("POST", "agree", { cookie, body: { version: p.body.termsVersion } });
    return cookie;
  }

  /** 作品 (文章) を出して ID を返す。 */
  async function post(cookie: string, title = "冬の朝", text = "窓の結露に\n指で描いた猫", now = NOW) {
    const r = await call("POST", "works", { cookie, now, body: { kind: "text", title, text } });
    return r.body.id as string;
  }

  /** 届いた作品を 1 つ読む (なければ null)。 */
  async function next(cookie: string, now = NOW) {
    const r = await call("GET", "gallery", { cookie, now });
    return r.body.work as Record<string, unknown> | null;
  }

  /** 届いた作品に絵文字を返す。 */
  const react = (cookie: string, id: string, emoji = "👏", now = NOW) =>
    call("POST", `gallery/${id}/react`, { cookie, now, body: { emoji } });

  return { env, d1: f.d1, call, signUp, member, post, next, react };
}
