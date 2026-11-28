// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の最重要の指定: 送る前に、電話番号・メールアドレス・URL・SNS の ID・住所らしいものを見つけたら止める (端末とサーバーの両方)。
// 端末 (src/PostForm.tsx) とサーバー (src/worker/api.ts) が同じ関数 src/pii.ts の findPersonalInfo を使う。
import { expect, test } from "vitest";
import { findPersonalInfo } from "../../../src/pii";

test("AC-1: ふつうの作品の題と文章は止めない (null)", () => {
  for (const s of [
    "冬の朝",
    "窓の結露に\n指で描いた猫が\n昼にはもう泣いたあとみたいになっていた",
    "2026年の夏、川の手前で描いた",
    "この LINE 送る? 送らない?",
    "30代・通勤用",
    "ラーメンかカレー",
    "11月28日の飲み会いく?",
    "東京駅で待ち合わせ",
    "メールで返すか電話するか",
    "@",
    "",
  ])
    expect(findPersonalInfo(s), s).toBeNull();
});

test("AC-2: 電話番号 (区切り・全角・+81 を含む)", () => {
  for (const s of [
    "090-1234-5678 に電話して",
    "０９０１２３４５６７８",
    "03 1234 5678",
    "+81 90 1234 5678",
    "(03)1234-5678",
  ])
    expect(findPersonalInfo(s), s).toBe("電話番号");
});

test("AC-3: メールアドレス", () => {
  for (const s of ["hitori@example.com まで", "ＨＩＴＯＲＩ＠ＥＸＡＭＰＬＥ．ＣＯＭ", "a.b+c@example.com"])
    expect(findPersonalInfo(s), s).toBe("メールアドレス");
});

test("AC-4: URL", () => {
  for (const s of ["https://example.com を見て", "http://x.test/a", "www.example.org", "example.com で見た"])
    expect(findPersonalInfo(s), s).toBe("URL");
});

test("AC-5: SNS の ID", () => {
  for (const s of ["@taro_123 に聞いて", "インスタは @night.owl2", "LINE ID: taro123", "ラインID taro"])
    expect(findPersonalInfo(s), s).toBe("SNS の ID");
});

test("AC-6: 住所", () => {
  for (const s of ["東京都新宿区西新宿2-8-1", "〒160-0023", "1丁目3番地の家", "大阪市北区梅田3-1-1"])
    expect(findPersonalInfo(s), s).toBe("住所");
});
