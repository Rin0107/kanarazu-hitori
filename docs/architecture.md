# kanarazu-hitori — 設計

持ち主: **engineer**。設計を変えたら、同じ PR でここを書き直す。

## ドメインの言葉

- **服** (clothing): 写真・種類 (top / bottom / outer / dress / shoes / accessory)・暖かさ (1〜5)・名前
- **コーデ** (outfit): ある日に着た服の組と、その日の最高/最低気温・湿度・降水量
- **おすすめ**: 今日の天気から要る暖かさの合計を決め、手持ちの服から一番近い組を選ぶ (`src/recommend.ts`)
- **同意** (agree): 規約とポリシーの今の版 (`src/terms.ts` の `TERMS_VERSION`) に同意したこと。初めて使うときに 1 回、版が上がったらもう一度。`profiles.agreed_version` に版だけを持つ
- **呼び名** (nickname): 形容 + 動物の自動の名前 (`src/nickname.ts`)。名前は受け取らず、画面に出る作者の名前はこれだけ
- **似た日**: 平均気温 ±2℃・湿度 ±15% の過去のコーデ

## 層と依存の向き

- Worker (`src/worker/`)
  - `index.ts` — 入口。`/api/` の外は静的ファイル (`ASSETS`)。`/api/` は Origin の検査 → ログイン → セッションから利用者 ID → `api.ts`
  - `api.ts` — 利用者の API (機能を足す場所)。`Store` の関数だけを呼ぶ
  - `db.ts` (守り) — D1 に触れる唯一の場所。全部 userId で絞る。件数の上限 (`LIMITS`)
  - `google.ts` — Google のログイン (OpenID Connect の id_token を Google の公開鍵で確かめる。scope は openid だけ。client secret なし)。state と nonce は D1 に 5 分
  - `google-client.ts` — Google の OAuth クライアント ID (公開してよい値)
  - `auth.ts` (守り、もう呼ばない) — パスキーの名残。人が消す
  - `session.ts` (守り) — `__Host-sid` Cookie と、D1 の指紋 (SHA-256)
  - `photo.ts` (守り) — 写真の検査 (WebP/JPEG・300KB・Exif/XMP/IPTC なし)
  - `security.ts` (守り) — 守りのヘッダー
- 画面 (`src/`)
  - 決まり (純粋な関数): `recommend.ts`・`weather.ts`・`shrink.ts` の `fitSize`/`encodeSmall`
  - 通信: `client.ts` (zod で答えを検査)・`google.ts` (Google の画面へ移る・戻った id_token をサーバーへ渡す)
  - 端末の保存: `storage.ts` (選んだ市だけ)
  - UI: `App.tsx`

## API

| 方法         | 道                           | 中身                                                                                                                                |
| ------------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| POST         | `/api/auth/register/options` | `{displayName?}` → `{challengeId, options}`                                                                                         |
| POST         | `/api/auth/register/verify`  | `{challengeId, response}` → Cookie                                                                                                  |
| POST         | `/api/auth/login/options`    | → `{challengeId, options}`                                                                                                          |
| POST         | `/api/auth/login/verify`     | `{challengeId, response}` → Cookie                                                                                                  |
| POST         | `/api/auth/logout`           | Cookie を消す                                                                                                                       |
| GET          | `/api/me`                    | `{signedIn: true}` か 401                                                                                                           |
| DELETE       | `/api/account`               | アカウントと全データを消す                                                                                                          |
| GET          | `/api/profile`               | なければ作る → `{agreedVersion, termsVersion, nickname}` (利用者 ID は出さない)                                                     |
| POST         | `/api/agree`                 | `{version}` (今の版だけ。違えば 400) → `{ok: true}`                                                                                 |
| POST         | `/api/works`                 | `{kind: "text", title, text}` か `{kind: "url", title, url}` か `{kind: "image", title, photo(base64)}` → 201 `{id}` (検査の順は下) |
| GET          | `/api/works/:id/photo`       | 絵の作品の写真 (作者と、その作品が届いた人だけ。no-store)                                                                           |
| GET          | `/api/gallery`               | 同意していれば、届いた作品を 1 つ → `{work}` (なければ null。作者の利用者 ID は出さない)                                            |
| POST         | `/api/gallery/:id/react`     | `{emoji}` (👏 ✨ 💛 🌱 のどれか 1 つ) → `{ok: true}`。届いていなければ 404、1 時間に 300 回まで (429)                               |
| GET/POST     | `/api/clothes`               | 一覧 (写真なし) / `{kind, warmth, label, photo(base64)}`                                                                            |
| GET          | `/api/clothes/:id/photo`     | 写真 (本人だけ、no-store)                                                                                                           |
| PATCH/DELETE | `/api/clothes/:id`           | `{kind?, warmth?, label?}` / 消す                                                                                                   |
| GET/POST     | `/api/outfits`               | `?limit=` / `{wornOn, itemIds, tempMax, tempMin, humidity, precip}`                                                                 |
| DELETE       | `/api/outfits/:id`           | 消す                                                                                                                                |
| GET          | `/api/export`                | 服 (写真つき) とコーデの JSON                                                                                                       |

GET 以外は `Origin` が `env.ORIGIN` と同じときだけ。応答は `Cache-Control: private, no-store`。

`POST /api/works` の検査の順 (どれかで止まれば保存しない):

1. 形 (zod の discriminatedUnion。kind は text / url / image) → 400 「形が違う」
2. 規約の今の版に同意しているか → 403
3. 題を trim、文章の前後の空白を trim (中の改行は残す)。空なら 400 「形が違う」
4. 題は 20 字・文章は 400 字まで (字数は `[...s].length`)
5. 制御文字 (文章は改行 `\n` だけ許す) → 400 「使えない文字がある」
6. URL は 300 字まで、`https:` でホストがあるものだけ
7. 題・文章の順に `findPersonalInfo` (`src/pii.ts`)。見つかれば 400 「個人が分かることは書けません (種類)」。URL の欄は見ない
8. image のときだけ、写真を `checkPhoto` (`src/worker/photo.ts`) で検査。通らなければ 400 (その理由)。image では text も url も null
9. 持てる作品は 20 点まで (400)、24 時間に 5 点まで (429。`actions` の "post" で数える)

## 届ける順番

`GET /api/gallery` は、返していない届け先があればその作品を、なければ新しく 1 つ選んで届ける (`Store.next`)。
選ぶ順は「返した数 − 届いた数」が大きい作者が先。同じなら届いた数が少ない作品、それも同じなら古い作品が先。

## 仕様との対応

- `spec/Access.tla` の `OwnerOnly` — `tests/unit/db.test.ts`・`worker.test.ts` の `Spec_OwnerOnly`
- `spec/Access.tla` の `NoExpiredAccess` — `tests/unit/db.test.ts` の `Spec_NoExpiredAccess`
- `spec/recommend.smt2` — `tests/unit/recommend.test.ts` の PBT (寒いほど下がらない)

## 配り方

`npm run bundle` が `dist/` (静的) と `bundle/worker.js` (Worker を 1 ファイルに) を作る。
`wk deploy` がそれと `migrations/` を deploy ブランチに置き、本番の `wrangler.jsonc` (名前・D1 の database_id・ORIGIN) を作る。
Cloudflare で動くのは版固定の wrangler だけ (工場の書いたコードは鍵のある所で動かない)。

## 決めたこと

- 2026-11-15 ログインはパスキーだけ (Google 認証は OAuth の secret とメールが付くのでやめた)。持ち主の決定
- 2026-11-15 服は写真で登録 (持ち主の指定)。R2 は無料でもカードが要るので、D1 に 1 枚 300KB まで
- 2026-12-09 ログインは Google だけ (パスキーはやめる)。持ち主の決定「きせかえもほかも、ぱすきーじゃなくてGoogleろぐいんだけ、にして」。秘密の値を持たないよう、id_token を公開鍵で確かめる形 (client secret なし)・scope は openid だけ・sub は指紋だけ
