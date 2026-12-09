// テスト用の「Google」: RSA の鍵を作り、id_token に署名する。本物の Google には繋がない。
import { vi } from "vitest";
import { GOOGLE_CERTS, type Jwk } from "../../src/worker/google";

export const CLIENT_ID = "test-client.apps.googleusercontent.com";

const pair = (await crypto.subtle.generateKey(
  {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  },
  true,
  ["sign", "verify"],
)) as CryptoKeyPair;
const pub = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey;
export const KID = "test-kid";
export const JWK: Jwk = { kid: KID, kty: "RSA", n: pub.n as string, e: pub.e as string };

const b64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const enc = (v: unknown) => b64(new TextEncoder().encode(JSON.stringify(v)));

/** 署名した id_token。claims は既定 (iss・aud・exp・iat) に上書きする。 */
export async function mint(
  claims: Record<string, unknown>,
  header: Record<string, unknown> = {},
  nowMs = Date.now(),
) {
  const h = enc({ alg: "RS256", kid: KID, typ: "JWT", ...header });
  const p = enc({
    iss: "https://accounts.google.com",
    aud: CLIENT_ID,
    iat: Math.floor(nowMs / 1000),
    exp: Math.floor(nowMs / 1000) + 3600,
    ...claims,
  });
  const sig = new Uint8Array(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${h}.${p}`)),
  );
  return `${h}.${p}.${b64(sig)}`;
}

/** fetch を差し替え、Google の公開鍵の URL にだけテストの鍵を返す。 */
export function stubGoogleCerts() {
  const f = vi.fn(async (url: string) =>
    url === GOOGLE_CERTS ? Response.json({ keys: [JWK] }) : new Response("no", { status: 404 }),
  );
  vi.stubGlobal("fetch", f);
  return f;
}
