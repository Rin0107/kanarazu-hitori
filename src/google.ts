// Google でのログイン (持ち主の決定 2026-12-09: ログインは Google だけ)。パスワードもメールも、この画面では扱わない。
// 1. サーバーに頼んで Google の画面の URL をもらい (state と nonce はサーバーが決めて 5 分だけ覚える)、そこへ移る
// 2. Google から "/#id_token=…&state=…" で戻ったら、id_token を URL と履歴から消してからサーバーに渡す
import { z } from "zod";
import { call } from "./client";

const Start = z.object({ url: z.string().startsWith("https://") });
const Ok = z.object({ ok: z.literal(true) });

/** Google の画面へ移る。 */
export async function startGoogle(
  go: (url: string) => void = (u) => window.location.assign(u),
): Promise<void> {
  const r = await call("auth/google/start", Start, { method: "POST" });
  go(r.url);
}

/** Google から戻ったところなら、ログインを済ませて true。戻りでなければ false。やめた・失敗したら例外。 */
export async function finishGoogle(
  loc: Pick<Location, "hash" | "pathname" | "search"> = window.location,
  hist: Pick<History, "replaceState"> = window.history,
): Promise<boolean> {
  const h = new URLSearchParams(loc.hash.slice(1));
  const idToken = h.get("id_token");
  const state = h.get("state");
  if (idToken === null && !h.has("error")) return false;
  // id_token を URL・履歴・画面の共有に残さない
  hist.replaceState(null, "", loc.pathname + loc.search);
  if (idToken === null || state === null) throw new Error("Google でのログインをやめた");
  await call("auth/google/finish", Ok, { method: "POST", body: { state, idToken } });
  return true;
}
