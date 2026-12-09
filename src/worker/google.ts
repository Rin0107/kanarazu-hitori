// ログインは Google だけ (持ち主の決定 2026-12-09)。OpenID Connect の id_token を、秘密の値なしで確かめる。
// - 頼むのは scope=openid だけ。メール・名前・写真は Google に頼まない・受け取らない・残さない
// - サーバー (D1) に置くのは Google の利用者番号 (sub) の SHA-256 の指紋だけ (google_logins)。sub そのものは持たない
// - client secret は使わない (持たない)。id_token の署名を Google の公開鍵 (JWKS) で確かめ、iss・aud・exp・nonce を見る
// - state と nonce は challenges に 5 分だけ置き、1 回使ったら消す (別の画面から持ち込んだ id_token を受けない)
import type { Store } from "./db";
import { fingerprint, randomId } from "./session";

export const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
export const CHALLENGE_TTL_MS = 300_000; // 5 分
const SKEW_S = 300; // 時計のずれを 5 分まで許す
const CERTS_TTL_MS = 3_600_000; // 公開鍵は 1 時間だけ覚える

export interface Jwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
}
/** Google の公開鍵を読む関数 (テストでは差し替える)。fresh なら覚えたものを使わずに読み直す。 */
export type Certs = (fresh: boolean) => Promise<Jwk[]>;

let cached: { keys: Jwk[]; until: number } | null = null;

/** Google の公開鍵 (JWKS) を読む。1 時間は覚えておく。 */
export const googleCerts: Certs = async (fresh) => {
  if (!fresh && cached !== null && cached.until > Date.now()) return cached.keys;
  const res = await fetch(GOOGLE_CERTS);
  if (!res.ok) throw new Error("公開鍵を読めない");
  const keys = ((await res.json()) as { keys: Jwk[] }).keys;
  cached = { keys, until: Date.now() + CERTS_TTL_MS };
  return keys;
};

/**
 * e2e だけ: 手元の wrangler dev (ORIGIN が http://localhost:) のときだけ、テストの公開鍵 (JWKS の JSON) を Google の鍵の代わりに使う。
 * 本番・プレビューの ORIGIN は https なので、値があっても効かない (wk deploy は vars を ORIGIN だけにする)。
 */
export function localTestCerts(origin: string, jwks: string | undefined): Certs | null {
  if (jwks === undefined || jwks === "" || !origin.startsWith("http://localhost:")) return null;
  const keys = (JSON.parse(jwks) as { keys: Jwk[] }).keys;
  return async () => keys;
}

function fromBase64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function decodePart(s: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(fromBase64url(s)));
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function verifySignature(jwk: Jwk, data: string, sig: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      fromBase64url(sig),
      new TextEncoder().encode(data),
    );
  } catch {
    return false;
  }
}

/** id_token を確かめ、Google の利用者番号 (sub) を返す。成り立たなければ null。 */
export async function verifyIdToken(
  token: string,
  expect: { clientId: string; nonce: string; now: number },
  certs: Certs,
): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts as [string, string, string];
  const header = decodePart(h);
  const claims = decodePart(p);
  if (header === null || claims === null || header.alg !== "RS256" || typeof header.kid !== "string")
    return null;
  const kid = header.kid;
  let jwk = (await certs(false)).find((k) => k.kid === kid);
  // Google は鍵を入れ替える。知らない kid なら 1 回だけ読み直す
  jwk ??= (await certs(true)).find((k) => k.kid === kid);
  if (jwk === undefined || !(await verifySignature(jwk, `${h}.${p}`, sig))) return null;
  const nowS = expect.now / 1000;
  const ok =
    typeof claims.iss === "string" &&
    ISSUERS.has(claims.iss) &&
    claims.aud === expect.clientId &&
    typeof claims.exp === "number" &&
    claims.exp + SKEW_S > nowS &&
    typeof claims.iat === "number" &&
    claims.iat - SKEW_S <= nowS &&
    claims.nonce === expect.nonce &&
    typeof claims.sub === "string" &&
    /^[A-Za-z0-9_-]{1,255}$/.test(claims.sub);
  return ok ? (claims.sub as string) : null;
}

/** Google の画面へ行く URL を作る。state と nonce は D1 に 5 分。戻り先は origin の "/" (Google に登録する URI と同じ)。 */
export async function googleStart(
  store: Store,
  origin: string,
  clientId: string,
  now: number,
): Promise<string> {
  const state = randomId(16);
  const nonce = randomId(16);
  await store.putChallenge(state, nonce, "google", null, now + CHALLENGE_TTL_MS);
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/`,
    response_type: "id_token",
    scope: "openid",
    nonce,
    state,
    prompt: "select_account",
  });
  return `${GOOGLE_AUTH}?${q}`;
}

/**
 * Google から戻った id_token を確かめ、利用者 ID を返す (だめなら null)。
 * - 前に Google でつないだ人は、その利用者
 * - ログイン中 (パスキーのころのセッションが残っている) でまだ Google をつないでいなければ、その利用者に Google をつなぐ (データの引き継ぎ)
 * - どちらでもなければ、新しい利用者を作る
 */
export async function googleFinish(
  store: Store,
  input: { clientId: string; state: string; idToken: string; now: number; currentUser: string | null },
  certs: Certs,
): Promise<string | null> {
  const c = await store.takeChallenge(input.state, "google", input.now);
  if (c === null) return null;
  const sub = await verifyIdToken(
    input.idToken,
    { clientId: input.clientId, nonce: c.challenge, now: input.now },
    certs,
  );
  if (sub === null) return null;
  const subject = await fingerprint(`google:${sub}`);
  const known = await store.findGoogleUser(subject);
  if (known !== null) return known;
  if (input.currentUser !== null && (await store.linkGoogle(input.currentUser, subject, input.now)))
    return input.currentUser;
  const userId = randomId(16);
  await store.createUserWithGoogle(userId, subject, input.now);
  return userId;
}
