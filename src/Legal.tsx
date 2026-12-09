// 利用規約とプライバシーポリシー (持ち主の最重要の指定: 画面からいつでも読める)。
// 本文は JSX の文字だけ。生の HTML は差し込まない。
export type LegalKind = "terms" | "privacy";

const TITLES: Record<LegalKind, string> = {
  terms: "利用規約",
  privacy: "プライバシーポリシー",
};

function Terms() {
  return (
    <>
      <h3>書いてはいけないこと</h3>
      <ul>
        <li>
          自分や他人の名前・住所・電話番号・メールアドレス・学校や勤め先・SNS の ID など、個人が分かること
        </li>
        <li>誹謗中傷</li>
        <li>違法な内容</li>
        <li>宣伝</li>
        <li>他人の作品</li>
      </ul>
      <h3>運営ができること</h3>
      <p>この規約に合わない作品は、運営が非表示や削除にします。くり返す場合は、利用の停止をします。</p>
      <h3>免責</h3>
      <p>
        届く作品は、ほかの利用者が出したものです。運営は内容を保証しません。このアプリを使って起きたことに、運営は責任を負いません。
      </p>
      <h3>使える年齢</h3>
      <p>18 歳以上の方が使えます。</p>
      <h3>規約を変えるとき</h3>
      <p>画面でお知らせし、もう一度同意をもらいます。</p>
    </>
  );
}

function Privacy() {
  return (
    <>
      <h3>集めるもの</h3>
      <ul>
        <li>ランダムな利用者 ID</li>
        <li>
          Google のアカウントの番号の指紋 (元に戻せない形。メールアドレス・名前・顔の画像は受け取らない)
        </li>
        <li>同意した規約の版</li>
        <li>自動で付く呼び名</li>
        <li>作品 (題・文章・URL・Exif を消した絵)</li>
        <li>どの作品が誰に届いたかと、返した絵文字</li>
      </ul>
      <h3>集めないもの</h3>
      <p>名前・メールアドレス・パスワード・電話番号・IP アドレス・位置は集めません。</p>
      <h3>使い道</h3>
      <p>作品を 1 人に届けることと、作者に「何人に届いたか」と絵文字の数を見せることだけに使います。</p>
      <h3>置く場所</h3>
      <p>Cloudflare のサーバーに置きます。</p>
      <h3>残す期間</h3>
      <p>
        作品は自分で消すまで残します。作品を消すと、その届け先と絵文字も消えます。アカウントを削除すると、全部消えます。
      </p>
      <h3>見せないもの</h3>
      <p>
        誰が反応したかは、作者にも見せません。届いた作品の作者は呼び名だけを見せ、利用者 ID は見せません。
      </p>
      <h3>第三者</h3>
      <p>集めたものは第三者に渡しません。</p>
      <h3>問い合わせ</h3>
      <p>アプリの中の問い合わせフォームから受け付けます (準備中)。</p>
    </>
  );
}

export function LegalDialog({ kind, onClose }: { kind: LegalKind; onClose: () => void }) {
  const title = TITLES[kind];
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="dialog">
      <div className="dialog-body">
        <h2>{title}</h2>
        {kind === "terms" ? <Terms /> : <Privacy />}
        <button type="button" onClick={onClose}>
          閉じる
        </button>
      </div>
    </div>
  );
}
