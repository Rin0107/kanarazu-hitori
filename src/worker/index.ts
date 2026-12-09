// Worker の入口。静的ファイル (ASSETS) と /api/ を分ける。
// /api/ の決まり:
//   - GET 以外は Origin が env.ORIGIN と同じときだけ受ける (ほかのサイトからの書き込みを止める。Cookie は SameSite=Strict)
//   - ログインとログアウトとアカウントの削除はここで扱い、ほかは src/worker/api.ts に、セッションから決めた利用者 ID を渡す
//   - 失敗の中身は外に出さない。ログには固定の文だけ (本文や利用者の情報を残さない)
import { handleApi, json, readJson } from "./api";
import { Store, type DbEnv } from "./db";
import { googleCerts, googleFinish, googleStart, localTestCerts, type Certs } from "./google";
import { GOOGLE_CLIENT_ID } from "./google-client";
import { harden } from "./security";
import { clearCookie, currentUser, endSession, startSession } from "./session";
import { z } from "zod";

export interface Env extends DbEnv {
  ASSETS: Fetcher;
  /** 本番の origin (https://<名前>.<アカウント>.workers.dev)。Google から戻る先と、書き込みの Origin の検査に使う */
  ORIGIN: string;
  /** Google の OAuth クライアント ID (公開してよい値)。手元の確認用。なければ src/worker/google-client.ts の値 */
  GOOGLE_CLIENT_ID?: string;
  /** e2e だけ: テストの公開鍵 (JWKS の JSON)。ORIGIN が http://localhost: のときだけ効く (src/worker/google.ts) */
  GOOGLE_TEST_JWKS?: string;
}

const Finish = z.object({
  state: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  idToken: z
    .string()
    .max(4096)
    .regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/),
});

function withCookie(res: Response, cookie: string): Response {
  res.headers.set("Set-Cookie", cookie);
  return res;
}

export async function route(
  req: Request,
  env: Env,
  now: number,
  certs: Certs = googleCerts,
): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.slice("/api/".length);
  if (req.method !== "GET" && req.headers.get("Origin") !== env.ORIGIN)
    return json({ error: "origin が違う" }, 403);
  const store = new Store(env);

  if (req.method === "POST" && (path === "auth/google/start" || path === "auth/google/finish")) {
    const clientId = env.GOOGLE_CLIENT_ID ?? GOOGLE_CLIENT_ID;
    if (clientId === "") return json({ error: "Google のログインの準備ができていない" }, 503);
    if (path === "auth/google/start")
      return json({ url: await googleStart(store, env.ORIGIN, clientId, now) });
    const p = Finish.safeParse(await readJson(req));
    if (!p.success) return json({ error: "形が違う" }, 400);
    const userId = await googleFinish(
      store,
      {
        clientId,
        state: p.data.state,
        idToken: p.data.idToken,
        now,
        currentUser: await currentUser(req, store, now),
      },
      certs,
    );
    if (userId === null) return json({ error: "Google でのログインを確かめられない" }, 401);
    return withCookie(json({ ok: true }), await startSession(store, userId, now));
  }
  if (req.method === "POST" && path === "auth/logout")
    return withCookie(json({ ok: true }), await endSession(req, store));

  const userId = await currentUser(req, store, now);
  if (userId === null) return withCookie(json({ error: "ログインしていない" }, 401), clearCookie());
  if (req.method === "GET" && path === "me") return json({ signedIn: true });
  // パスキーのころの人に「Google をつなぐ」を出すため
  if (req.method === "GET" && path === "auth/google") return json({ linked: await store.hasGoogle(userId) });
  if (req.method === "DELETE" && path === "account") {
    await store.deleteUser(userId);
    return withCookie(json({ ok: true }), clearCookie());
  }
  return handleApi(req, path, store, userId, now);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (!new URL(req.url).pathname.startsWith("/api/")) return harden(await env.ASSETS.fetch(req));
    try {
      const certs = localTestCerts(env.ORIGIN, env.GOOGLE_TEST_JWKS) ?? googleCerts;
      return harden(await route(req, env, Date.now(), certs), true);
    } catch {
      console.error("api: 処理に失敗した");
      return harden(json({ error: "失敗した" }, 500), true);
    }
  },
} satisfies ExportedHandler<Env>;
