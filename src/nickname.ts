// 自動の呼び名。画面に出る作者の名前はこれだけ (名前は受け取らない・持たない)。
// 個人を思わせる言葉 (英数字・記号) を使わない。

export const NICK_ADJ = [
  "ゆうやけ",
  "しずかな",
  "ちいさな",
  "あおい",
  "ねむい",
  "はやい",
  "まるい",
  "とおくの",
] as const;
export const NICK_ANIMALS = [
  "リス",
  "カモメ",
  "ネコ",
  "クジラ",
  "キツネ",
  "フクロウ",
  "カメ",
  "ウサギ",
] as const;

/** 形容と動物を 1 つずつつなぐ (rand を 2 回呼ぶ)。 */
export function makeNickname(rand: () => number = Math.random): string {
  return (NICK_ADJ[Math.floor(rand() * 8)] as string) + (NICK_ANIMALS[Math.floor(rand() * 8)] as string);
}
