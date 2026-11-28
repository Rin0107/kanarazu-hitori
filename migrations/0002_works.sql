-- 持ち主の許可 2026-11-28。名前・IP は持たない。
-- 守りの部分 (wakuwaku guard で書き換え禁止)。作品・届け先・絵文字の反応と、同意した規約の版・自動の呼び名だけを持つ。

CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  agreed_version INTEGER NOT NULL DEFAULT 0,
  nickname TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE works (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'text', 'url')),
  title TEXT NOT NULL,
  text TEXT,
  url TEXT,
  photo BLOB,
  photo_type TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX works_user ON works(user_id, created_at);

CREATE TABLE deliveries (
  work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  viewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT CHECK (emoji IN ('👏', '✨', '💛', '🌱')),
  created_at INTEGER NOT NULL,
  reacted_at INTEGER,
  PRIMARY KEY (work_id, viewer_id)
);
CREATE INDEX deliveries_viewer ON deliveries(viewer_id);

CREATE TABLE reports (
  work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (work_id, user_id)
);

CREATE TABLE actions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
