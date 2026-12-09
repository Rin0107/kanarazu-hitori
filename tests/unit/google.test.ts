// Google の id_token を確かめるところ (署名・iss・aud・exp・iat・nonce・sub) と、公開鍵の読み方。
import { afterEach, describe, expect, test, vi } from "vitest";
import { GOOGLE_CERTS, googleCerts, localTestCerts, verifyIdToken, type Jwk } from "../../src/worker/google";
import { CLIENT_ID, JWK, KID, mint, stubGoogleCerts } from "./google-key";

const NOW = Date.now();
const expect_ = { clientId: CLIENT_ID, nonce: "n1", now: NOW };
const certs = async () => [JWK];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("verifyIdToken", () => {
  test("正しい id_token なら sub", async () => {
    expect(await verifyIdToken(await mint({ sub: "123", nonce: "n1" }), expect_, certs)).toBe("123");
    const old = await mint({ sub: "123", nonce: "n1", iss: "accounts.google.com" });
    expect(await verifyIdToken(old, expect_, certs)).toBe("123");
  });

  test("中身が 1 つでも違えば null", async () => {
    const s = NOW / 1000;
    for (const claims of [
      { iss: "https://evil.example" },
      { iss: 1 },
      { aud: "other-client" },
      { aud: [CLIENT_ID] },
      { exp: s - 301 },
      { exp: "later" },
      { iat: s + 301 },
      { iat: undefined },
      { nonce: "n2" },
      { sub: undefined },
      { sub: 123 },
      { sub: "" },
      { sub: "a b" },
      { sub: "x".repeat(256) },
    ])
      expect(
        await verifyIdToken(await mint({ sub: "1", nonce: "n1", ...claims }), expect_, certs),
        JSON.stringify(claims),
      ).toBeNull();
  });

  test("時計のずれは 5 分まで許す", async () => {
    const s = Math.floor(NOW / 1000);
    expect(
      await verifyIdToken(await mint({ sub: "1", nonce: "n1", exp: s - 299, iat: s + 299 }), expect_, certs),
    ).toBe("1");
  });

  test("署名・鍵・形が違えば null", async () => {
    const good = await mint({ sub: "1", nonce: "n1" });
    const [h, p, sig] = good.split(".") as [string, string, string];
    const other = (await mint({ sub: "2", nonce: "n1" })).split(".")[1] as string;
    for (const t of [
      `${h}.${other}.${sig}`, // 中身を差し替えた
      `${h}.${p}.${sig.slice(0, -4)}AAAA`, // 署名が違う
      `${h}.${p}`,
      `${h}.${p}.${sig}.x`,
      `e30.${p}.${sig}`, // alg・kid がない
      `${h}.bm90IGpzb24.${sig}`, // 中身が JSON でない
      `${h}.WzFd.${sig}`, // 中身が配列
      `${h}.bnVsbA.${sig}`, // 中身が null
      await mint({ sub: "1", nonce: "n1" }, { alg: "HS256" }),
      await mint({ sub: "1", nonce: "n1" }, { kid: 1 }),
      await mint({ sub: "1", nonce: "n1" }, { kid: "unknown" }),
    ])
      expect(await verifyIdToken(t, expect_, certs), t.slice(0, 40)).toBeNull();
    const badKey: Jwk = { ...JWK, n: "AQAB" };
    expect(await verifyIdToken(good, expect_, async () => [badKey])).toBeNull();
    const broken: Jwk = { ...JWK, kty: "EC" };
    expect(await verifyIdToken(good, expect_, async () => [broken])).toBeNull();
  });

  test("知らない kid なら 1 回だけ読み直す (Google の鍵の入れ替え)", async () => {
    const calls: boolean[] = [];
    const rotating = async (fresh: boolean) => {
      calls.push(fresh);
      return fresh ? [JWK] : [{ ...JWK, kid: "old" }];
    };
    expect(await verifyIdToken(await mint({ sub: "1", nonce: "n1" }), expect_, rotating)).toBe("1");
    expect(calls).toEqual([false, true]);
    calls.length = 0;
    expect(
      await verifyIdToken(
        await mint({ sub: "1", nonce: "n1" }),
        expect_,
        async (f) => (calls.push(f), [JWK]),
      ),
    ).toBe("1");
    expect(calls).toEqual([false]);
  });
});

describe("googleCerts", () => {
  test("Google の公開鍵を読み、1 時間は覚える。fresh なら読み直す。読めなければ例外", async () => {
    const f = stubGoogleCerts();
    expect((await googleCerts(true))[0]?.kid).toBe(KID);
    expect(await googleCerts(false)).toEqual([JWK]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f).toHaveBeenCalledWith(GOOGLE_CERTS);
    vi.useFakeTimers({ now: Date.now() + 3_600_001 });
    await googleCerts(false);
    expect(f).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
    vi.stubGlobal("fetch", async () => new Response("no", { status: 500 }));
    await expect(googleCerts(true)).rejects.toThrow("公開鍵を読めない");
  });
});

describe("localTestCerts (e2e だけ)", () => {
  const jwks = JSON.stringify({ keys: [JWK] });
  test("ORIGIN が http://localhost: のときだけ、テストの鍵を使う", async () => {
    expect(await (localTestCerts("http://localhost:8787", jwks) as () => Promise<Jwk[]>)()).toEqual([JWK]);
    for (const [origin, v] of [
      ["https://yume-nikki.wakuwaku-factory.workers.dev", jwks],
      ["http://localhost.evil.example", jwks],
      ["http://127.0.0.1:8787", jwks],
      ["http://localhost:8787", undefined],
      ["http://localhost:8787", ""],
    ] as const)
      expect(localTestCerts(origin, v), origin).toBeNull();
  });
});
