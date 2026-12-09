-- ログインは Google だけ (持ち主の決定 2026-12-09)。パスキーはやめる。
-- 持つのは Google の利用者番号 (sub) の SHA-256 の指紋だけ。メール・名前・写真・sub そのものは持たない。
CREATE TABLE google_logins (
  subject_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

-- パスキーでログインする道はもうないので、公開鍵と、途中の問題を消す (表は src/worker/auth.ts を消すときに一緒に消す)
DELETE FROM passkeys;
DELETE FROM challenges;
