// 送る前に、電話番号・メールアドレス・URL・SNS の ID・住所らしいものを見つけて止めるための関数 (持ち主の最重要の指定)。
// 端末 (src/PostForm.tsx) とサーバー (src/worker/api.ts) の両方で同じこの関数を使う。

export type PiiKind = "電話番号" | "メールアドレス" | "URL" | "SNS の ID" | "住所";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const URL_LIKE =
  /https?:\/\/|www\.|[A-Za-z0-9-]+\.(?:com|net|org|jp|io|co|me|info|xyz|app|dev|test)(?![A-Za-z])/i;
const PHONE_CANDIDATE = /[+(]?\d[\d\s()-]{7,18}\d/g;
const SNS_AT = /(^|[^A-Za-z0-9_.])@[A-Za-z0-9_.]{2,30}/;
const SNS_LINE = /(?:line|ライン)\s*id/i;
const ADDRESS_POSTAL = /〒\s*\d{3}-?\d{4}/;
const ADDRESS_WORD = /丁目|番地/;
const ADDRESS_NUMBER = /[市区町村][^\s、。]{0,12}\d{1,4}[-−ー]\d{1,4}/;

function hasPhone(s: string): boolean {
  for (const c of s.match(PHONE_CANDIDATE) ?? []) {
    let d = c.replace(/\D/g, "");
    if (c.startsWith("+81")) d = "0" + d.slice(2);
    if (/^0\d{9,10}$/.test(d)) return true;
  }
  return false;
}

export function findPersonalInfo(text: string): PiiKind | null {
  const s = text.normalize("NFKC");
  if (EMAIL.test(s)) return "メールアドレス";
  if (URL_LIKE.test(s)) return "URL";
  if (hasPhone(s)) return "電話番号";
  if (SNS_AT.test(s) || SNS_LINE.test(s)) return "SNS の ID";
  if (ADDRESS_POSTAL.test(s) || ADDRESS_WORD.test(s) || ADDRESS_NUMBER.test(s)) return "住所";
  return null;
}
