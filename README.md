# kanarazu-hitori

作ったものを出すと、知らない誰か一人に必ず届き、絵文字の反応が返ってくる

**https://kanarazu-hitori.wakuwaku-factory.workers.dev/**

## これは何
規約に同意してGoogle で始め、届いた誰かの作品を展示室で 1 点見て絵文字を 1 つ返すと、自分の作品が 1 人に回る。自分の作品ごとに何人に届いたかと絵文字の数が見える。個人が分かることは端末とサーバーの両方で止める

## 使い方

<!-- スクリーンショットと、30 秒でわかる使い方 -->

## データについて

ログインは Google だけです。パスワードもメールアドレスも名前も持ちません (Google からも受け取りません)。
サーバーに置くのは、ランダムな利用者 ID・Google のアカウントの番号の指紋 (SHA-256)・登録した服 (写真)・コーデと、その日の気温と湿度の数字だけです。
写真は送る前に端末で縮め、撮った場所などの情報を消します。場所はサーバーに送りません。
「データを書き出す」でいつでも取り出せ、「アカウントと全データを消す」で全部消えます。詳しくは [DATA.md](DATA.md)。

## Google のログイン (持ち主が 1 回だけ用意する)

ログインは Google だけです (2026-12-09 持ち主の決定)。Google に頼むのは `openid` だけで、メールアドレス・名前・顔の画像は受け取りません。
サーバーに置くのは、Google のアカウントの番号 (sub) の SHA-256 の指紋だけです。client secret は使いません (どこにも置きません)。

1. Google Cloud Console の「API とサービス → 認証情報」で「OAuth クライアント ID」を作る (種類: ウェブ アプリケーション)
2. 「承認済みの JavaScript 生成元」に `https://kanarazu-hitori.wakuwaku-factory.workers.dev` と `http://localhost:8787`
3. 「承認済みのリダイレクト URI」に `https://kanarazu-hitori.wakuwaku-factory.workers.dev/` と `http://localhost:8787/` (最後の `/` まで同じに)
4. 同意画面 (OAuth 同意画面) は「外部」、スコープは足さない (openid だけ)。公開の状態を「本番」にする (テスト中のままだと、登録したテストユーザーしか入れない)
5. できたクライアント ID (`….apps.googleusercontent.com`。公開してよい値) を `src/worker/google-client.ts` の `GOOGLE_CLIENT_ID` に書き、いつもの流れで出す

ID が空のあいだは「Google のログインの準備ができていない」と出て、ログインできません。
パスキーで入っていた人は、セッション (30 日) が残っているうちにアカウントの設定の「Google をつなぐ」を押すと、同じアカウントに Google がつながり、データはそのまま使えます。

## 開発

```bash
npm ci
npm run db:local # 手元の D1 (SQLite) に migrations を流す
npm run dev      # 画面だけ (vite)。API ごと動かすなら npm run build && npx wrangler dev
npm run verify   # lint・型・テスト・ビルド・守りの検査
npm run e2e      # ブラウザでの検査 (wrangler dev と手元の D1。ログインの後の画面は単体テストで見る)
npm run bundle   # 配る形 (dist/ と bundle/worker.js)。wk deploy が使う
```

Cloudflare Workers と D1 で動いています。

---

[wakuwaku factory](https://github.com/Rin0107/ideas) が自動で作りました (アイディア: `00506-kanarazu-hitori`)。
