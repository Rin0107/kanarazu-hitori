// D1 に触れてよいのはこのファイルだけ (scripts/db-guard.mjs が CI で止める)。守りの部分 (wakuwaku guard で書き換え禁止)。
// 利用者のデータを読む・書く関数は全部 userId を受け取り、必ず `WHERE user_id = ?` を付ける (他人のデータを読めない・消せない)。
// 利用者をまたいで引くのは、ログインの途中 (Google の利用者番号の指紋・セッションの指紋から誰かを知る) だけ。
// 作品は利用者をまたいで届ける (next)。返すのは GalleryWork だけで、user_id は返さない (持ち主の許可 2026-11-28)。

import { makeNickname } from "../nickname";

export const EMOJIS = ["👏", "✨", "💛", "🌱"] as const;
export type Emoji = (typeof EMOJIS)[number];
export type Kind = "image" | "text" | "url";

export interface NewWork {
  id: string;
  kind: Kind;
  title: string;
  text: string | null;
  url: string | null;
  photo: Uint8Array | null;
  photoType: string | null;
}

/** 届いた人に見せる作品。作者の利用者 ID は入れない (呼び名だけ)。 */
export interface GalleryWork {
  id: string;
  kind: Kind;
  title: string;
  text: string | null;
  url: string | null;
  by: string;
  createdAt: number;
}

/** 自分の作品。誰が返したかは入れない (数だけ)。 */
export interface MyWork {
  id: string;
  kind: Kind;
  title: string;
  reached: number;
  reactions: Record<Emoji, number>;
  createdAt: number;
}

const DAY = 24 * 60 * 60 * 1000;

interface GalleryRow {
  id: string;
  kind: Kind;
  title: string;
  text: string | null;
  url: string | null;
  nick: string;
  created_at: number;
}

const GALLERY_COLS =
  "w.id, w.kind, w.title, w.text, w.url, COALESCE(p.nickname, 'だれか') AS nick, w.created_at";

function toGallery(r: GalleryRow): GalleryWork {
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    text: r.text,
    url: r.url,
    by: r.nick,
    createdAt: r.created_at,
  };
}

export interface DbEnv {
  DB: D1Database;
}

/** 1 人が持てる量の上限 (無料枠と、壊れたクライアントからサーバーを守る)。 */
export const LIMITS = { clothes: 500, outfits: 5000, itemsPerOutfit: 12 } as const;

export interface Passkey {
  userId: string;
  publicKey: Uint8Array<ArrayBuffer>;
  counter: number;
  transports: string[];
}

export interface Challenge {
  challenge: string;
  pendingUser: string | null;
}

export interface Clothing {
  id: string;
  kind: string;
  warmth: number;
  label: string;
  createdAt: number;
}

export interface NewClothing {
  id: string;
  kind: string;
  warmth: number;
  label: string;
  photo: Uint8Array;
  photoType: string;
}

export interface ClothingPatch {
  kind?: string | undefined;
  warmth?: number | undefined;
  label?: string | undefined;
}

export interface Outfit {
  id: string;
  wornOn: string;
  tempMax: number;
  tempMin: number;
  humidity: number;
  precip: number;
  itemIds: string[];
}

/** D1 の BLOB は、版によって ArrayBuffer・Uint8Array・数の配列で返る。どれでも Uint8Array にする。 */
export function toBytes(v: unknown): Uint8Array<ArrayBuffer> {
  if (v instanceof Uint8Array) return new Uint8Array(v);
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  throw new Error("BLOB でない");
}

interface ClothingRow {
  id: string;
  kind: string;
  warmth: number;
  label: string;
  created_at: number;
}

interface OutfitRow {
  id: string;
  worn_on: string;
  temp_max: number;
  temp_min: number;
  humidity: number;
  precip: number;
}

export class Store {
  readonly #db: D1Database;

  constructor(env: DbEnv) {
    this.#db = env.DB;
  }

  // ---- ログイン (利用者をまたぐのはここだけ) ----

  async putChallenge(
    id: string,
    challenge: string,
    purpose: string,
    pendingUser: string | null,
    expiresAt: number,
  ) {
    await this.#db
      .prepare(
        "INSERT INTO challenges (id, challenge, purpose, pending_user, expires_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(id, challenge, purpose, pendingUser, expiresAt)
      .run();
  }

  /** 問題を取り出して消す (1 回しか使えない)。期限切れ・用途違いは null。古い問題もここで掃除する。 */
  async takeChallenge(id: string, purpose: string, now: number): Promise<Challenge | null> {
    const row = await this.#db
      .prepare("SELECT challenge, purpose, pending_user, expires_at FROM challenges WHERE id = ?")
      .bind(id)
      .first<{ challenge: string; purpose: string; pending_user: string | null; expires_at: number }>();
    await this.#db.batch([
      this.#db.prepare("DELETE FROM challenges WHERE id = ?").bind(id),
      this.#db.prepare("DELETE FROM challenges WHERE expires_at <= ?").bind(now),
    ]);
    if (row === null || row.purpose !== purpose || row.expires_at <= now) return null;
    return { challenge: row.challenge, pendingUser: row.pending_user };
  }

  /** Google の利用者番号の指紋から、利用者を引く。 */
  async findGoogleUser(subjectHash: string): Promise<string | null> {
    const row = await this.#db
      .prepare("SELECT user_id FROM google_logins WHERE subject_hash = ?")
      .bind(subjectHash)
      .first<{ user_id: string }>();
    return row === null ? null : row.user_id;
  }

  async createUserWithGoogle(userId: string, subjectHash: string, now: number) {
    await this.#db.batch([
      this.#db.prepare("INSERT INTO users (id, created_at) VALUES (?, ?)").bind(userId, now),
      this.#db
        .prepare("INSERT INTO google_logins (subject_hash, user_id, created_at) VALUES (?, ?, ?)")
        .bind(subjectHash, userId, now),
    ]);
  }

  /** この利用者に Google がつながっているか (パスキーのころの人は、つなぐまで false)。 */
  async hasGoogle(userId: string): Promise<boolean> {
    const row = await this.#db.prepare("SELECT 1 FROM google_logins WHERE user_id = ?").bind(userId).first();
    return row !== null;
  }

  /** 今の利用者に Google をつなぐ (パスキーのころのアカウントの引き継ぎ)。もう別の Google がつながっていれば false。 */
  async linkGoogle(userId: string, subjectHash: string, now: number): Promise<boolean> {
    const r = await this.#db
      .prepare(
        "INSERT OR IGNORE INTO google_logins (subject_hash, user_id, created_at) SELECT ?, id, ? FROM users WHERE id = ?",
      )
      .bind(subjectHash, now, userId)
      .run();
    return r.meta.changes > 0;
  }

  // ---- パスキー: もう使わない (ログインは Google だけ)。src/worker/auth.ts (守りの部分、人だけが消せる) が
  // まだ呼ぶので残している。auth.ts を消すときに、この 3 つと Passkey の型も消す ----

  async createUserWithPasskey(
    userId: string,
    credentialId: string,
    key: Omit<Passkey, "userId">,
    now: number,
  ) {
    await this.#db.batch([
      this.#db.prepare("INSERT INTO users (id, created_at) VALUES (?, ?)").bind(userId, now),
      this.#db
        .prepare(
          "INSERT INTO passkeys (credential_id, user_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(credentialId, userId, key.publicKey, key.counter, JSON.stringify(key.transports), now),
    ]);
  }

  async findPasskey(credentialId: string): Promise<Passkey | null> {
    const row = await this.#db
      .prepare("SELECT user_id, public_key, counter, transports FROM passkeys WHERE credential_id = ?")
      .bind(credentialId)
      .first<{ user_id: string; public_key: unknown; counter: number; transports: string }>();
    if (row === null) return null;
    return {
      userId: row.user_id,
      publicKey: toBytes(row.public_key),
      counter: row.counter,
      transports: JSON.parse(row.transports) as string[],
    };
  }

  async updateCounter(userId: string, credentialId: string, counter: number) {
    await this.#db
      .prepare("UPDATE passkeys SET counter = ? WHERE credential_id = ? AND user_id = ?")
      .bind(counter, credentialId, userId)
      .run();
  }

  async putLogin(userId: string, sidHash: string, expiresAt: number, now: number) {
    await this.#db
      .prepare("INSERT INTO logins (sid_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(sidHash, userId, expiresAt, now)
      .run();
  }

  /** セッションの指紋から利用者を引く。期限切れは null (消す)。 */
  async findLogin(sidHash: string, now: number): Promise<string | null> {
    const row = await this.#db
      .prepare("SELECT user_id, expires_at FROM logins WHERE sid_hash = ?")
      .bind(sidHash)
      .first<{ user_id: string; expires_at: number }>();
    if (row === null) return null;
    if (row.expires_at <= now) {
      await this.deleteLogin(sidHash);
      return null;
    }
    return row.user_id;
  }

  async deleteLogin(sidHash: string) {
    await this.#db.prepare("DELETE FROM logins WHERE sid_hash = ?").bind(sidHash).run();
  }

  /** アカウントと全データを消す。 */
  async deleteUser(userId: string) {
    const ofMyWorks = "work_id IN (SELECT id FROM works WHERE user_id = ?)";
    await this.#db.batch(
      [
        this.#db.prepare(`DELETE FROM deliveries WHERE ${ofMyWorks}`).bind(userId),
        this.#db.prepare(`DELETE FROM reports WHERE ${ofMyWorks}`).bind(userId),
        this.#db.prepare("DELETE FROM deliveries WHERE viewer_id = ?").bind(userId),
      ]
        .concat(
          [
            "reports",
            "actions",
            "works",
            "profiles",
            "outfit_items",
            "outfits",
            "clothes",
            "logins",
            "google_logins",
            "passkeys",
          ].map((t) => this.#db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(userId)),
        )
        .concat([this.#db.prepare("DELETE FROM users WHERE id = ?").bind(userId)]),
    );
  }

  // ---- プロフィール (同意した規約の版と自動の呼び名だけ) ----

  /** なければ自動の呼び名つきで作り、今のものを返す。 */
  async ensureProfile(userId: string, now: number): Promise<{ agreedVersion: number; nickname: string }> {
    await this.#db
      .prepare("INSERT OR IGNORE INTO profiles VALUES (?, 0, ?, ?)")
      .bind(userId, makeNickname(), now)
      .run();
    return (await this.getProfile(userId)) as { agreedVersion: number; nickname: string };
  }

  async getProfile(userId: string): Promise<{ agreedVersion: number; nickname: string } | null> {
    const row = await this.#db
      .prepare("SELECT agreed_version, nickname FROM profiles WHERE user_id = ?")
      .bind(userId)
      .first<{ agreed_version: number; nickname: string }>();
    return row === null ? null : { agreedVersion: row.agreed_version, nickname: row.nickname };
  }

  /** 同意した規約の版を書く。プロフィールがなければ false。 */
  async agree(userId: string, version: number): Promise<boolean> {
    const r = await this.#db
      .prepare("UPDATE profiles SET agreed_version = ? WHERE user_id = ?")
      .bind(version, userId)
      .run();
    return r.meta.changes === 1;
  }

  // ---- 利用者のデータ (全部 user_id で絞る) ----

  async listClothes(userId: string): Promise<Clothing[]> {
    const { results } = await this.#db
      .prepare(
        "SELECT id, kind, warmth, label, created_at FROM clothes WHERE user_id = ? ORDER BY created_at, id",
      )
      .bind(userId)
      .all<ClothingRow>();
    return results.map((r) => ({
      id: r.id,
      kind: r.kind,
      warmth: r.warmth,
      label: r.label,
      createdAt: r.created_at,
    }));
  }

  /** 服を足す。上限に達していれば false。 */
  async addClothing(userId: string, c: NewClothing, now: number): Promise<boolean> {
    const n = await this.#count("clothes", userId);
    if (n >= LIMITS.clothes) return false;
    await this.#db
      .prepare(
        "INSERT INTO clothes (id, user_id, kind, warmth, label, photo, photo_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(c.id, userId, c.kind, c.warmth, c.label, c.photo, c.photoType, now)
      .run();
    return true;
  }

  async getPhoto(
    userId: string,
    id: string,
  ): Promise<{ photo: Uint8Array<ArrayBuffer>; photoType: string } | null> {
    const row = await this.#db
      .prepare("SELECT photo, photo_type FROM clothes WHERE id = ? AND user_id = ?")
      .bind(id, userId)
      .first<{ photo: unknown; photo_type: string }>();
    return row === null ? null : { photo: toBytes(row.photo), photoType: row.photo_type };
  }

  async updateClothing(userId: string, id: string, p: ClothingPatch): Promise<boolean> {
    const r = await this.#db
      .prepare(
        "UPDATE clothes SET kind = coalesce(?, kind), warmth = coalesce(?, warmth), label = coalesce(?, label) WHERE id = ? AND user_id = ?",
      )
      .bind(p.kind ?? null, p.warmth ?? null, p.label ?? null, id, userId)
      .run();
    return r.meta.changes > 0;
  }

  async deleteClothing(userId: string, id: string): Promise<boolean> {
    const res = await this.#db.batch([
      this.#db.prepare("DELETE FROM outfit_items WHERE item_id = ? AND user_id = ?").bind(id, userId),
      this.#db.prepare("DELETE FROM clothes WHERE id = ? AND user_id = ?").bind(id, userId),
    ]);
    return (res[1] as D1Result).meta.changes > 0;
  }

  async listOutfits(userId: string, limit: number): Promise<Outfit[]> {
    const { results } = await this.#db
      .prepare(
        "SELECT id, worn_on, temp_max, temp_min, humidity, precip FROM outfits WHERE user_id = ? ORDER BY worn_on DESC, created_at DESC LIMIT ?",
      )
      .bind(userId, limit)
      .all<OutfitRow>();
    const items = await this.#db
      .prepare("SELECT outfit_id, item_id FROM outfit_items WHERE user_id = ? ORDER BY item_id")
      .bind(userId)
      .all<{ outfit_id: string; item_id: string }>();
    const byOutfit = new Map<string, string[]>();
    for (const it of items.results)
      byOutfit.set(it.outfit_id, [...(byOutfit.get(it.outfit_id) ?? []), it.item_id]);
    return results.map((r) => ({
      id: r.id,
      wornOn: r.worn_on,
      tempMax: r.temp_max,
      tempMin: r.temp_min,
      humidity: r.humidity,
      precip: r.precip,
      itemIds: byOutfit.get(r.id) ?? [],
    }));
  }

  /** コーデを足す。上限なら "limit"、自分の服でない ID があれば "unknown-item"。 */
  async addOutfit(userId: string, o: Outfit, now: number): Promise<"ok" | "limit" | "unknown-item"> {
    if ((await this.#count("outfits", userId)) >= LIMITS.outfits) return "limit";
    const marks = o.itemIds.map(() => "?").join(", ");
    const own = await this.#db
      .prepare(`SELECT count(*) AS n FROM clothes WHERE user_id = ? AND id IN (${marks})`)
      .bind(userId, ...o.itemIds)
      .first<{ n: number }>();
    if ((own as { n: number }).n !== o.itemIds.length) return "unknown-item";
    await this.#db.batch([
      this.#db
        .prepare(
          "INSERT INTO outfits (id, user_id, worn_on, temp_max, temp_min, humidity, precip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(o.id, userId, o.wornOn, o.tempMax, o.tempMin, o.humidity, o.precip, now),
      ...o.itemIds.map((item) =>
        this.#db
          .prepare("INSERT INTO outfit_items (outfit_id, item_id, user_id) VALUES (?, ?, ?)")
          .bind(o.id, item, userId),
      ),
    ]);
    return "ok";
  }

  async deleteOutfit(userId: string, id: string): Promise<boolean> {
    const res = await this.#db.batch([
      this.#db.prepare("DELETE FROM outfit_items WHERE outfit_id = ? AND user_id = ?").bind(id, userId),
      this.#db.prepare("DELETE FROM outfits WHERE id = ? AND user_id = ?").bind(id, userId),
    ]);
    return (res[1] as D1Result).meta.changes > 0;
  }

  /** 書き出し用に、自分の服を写真つきで全部。 */
  async exportClothes(
    userId: string,
  ): Promise<(Clothing & { photo: Uint8Array<ArrayBuffer>; photoType: string })[]> {
    const { results } = await this.#db
      .prepare(
        "SELECT id, kind, warmth, label, created_at, photo, photo_type FROM clothes WHERE user_id = ? ORDER BY created_at, id",
      )
      .bind(userId)
      .all<ClothingRow & { photo: unknown; photo_type: string }>();
    return results.map((r) => ({
      id: r.id,
      kind: r.kind,
      warmth: r.warmth,
      label: r.label,
      createdAt: r.created_at,
      photo: toBytes(r.photo),
      photoType: r.photo_type,
    }));
  }

  // ---- 作品と届け先 (作品だけは利用者をまたいで届ける。user_id は返さない) ----

  async addWork(userId: string, w: NewWork, now: number) {
    await this.#db
      .prepare(
        "INSERT INTO works (id, user_id, kind, title, text, url, photo, photo_type, hidden, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
      )
      .bind(w.id, userId, w.kind, w.title, w.text, w.url, w.photo, w.photoType, now)
      .run();
  }

  async countWorks(userId: string): Promise<number> {
    const row = await this.#db
      .prepare("SELECT count(*) AS n FROM works WHERE user_id = ?")
      .bind(userId)
      .first<{ n: number }>();
    return (row as { n: number }).n;
  }

  /** 返していない届け先があればその作品、なければ新しく 1 つ選んで届ける。 */
  async next(userId: string, now: number): Promise<GalleryWork | null> {
    const pending = await this.#db
      .prepare(
        `SELECT ${GALLERY_COLS} FROM deliveries d JOIN works w ON w.id = d.work_id LEFT JOIN profiles p ON p.user_id = w.user_id WHERE d.viewer_id = ? AND d.emoji IS NULL AND w.hidden = 0 ORDER BY d.created_at ASC, w.id ASC LIMIT 1`,
      )
      .bind(userId)
      .first<GalleryRow>();
    if (pending !== null) return toGallery(pending);
    const pick = await this.#db
      .prepare(
        `SELECT ${GALLERY_COLS} FROM works w LEFT JOIN profiles p ON p.user_id = w.user_id WHERE w.user_id <> ?1 AND w.hidden = 0 AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.work_id = w.id AND d.viewer_id = ?1) AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.work_id = w.id AND r.user_id = ?1) ORDER BY ((SELECT count(*) FROM deliveries g WHERE g.viewer_id = w.user_id AND g.emoji IS NOT NULL) - (SELECT count(*) FROM deliveries d JOIN works x ON x.id = d.work_id WHERE x.user_id = w.user_id)) DESC, (SELECT count(*) FROM deliveries d WHERE d.work_id = w.id) ASC, w.created_at ASC, w.id ASC LIMIT 1`,
      )
      .bind(userId)
      .first<GalleryRow>();
    if (pick === null) return null;
    await this.#db
      .prepare(
        "INSERT INTO deliveries (work_id, viewer_id, emoji, created_at, reacted_at) VALUES (?, ?, NULL, ?, NULL)",
      )
      .bind(pick.id, userId, now)
      .run();
    return toGallery(pick);
  }

  /** 届いた作品に絵文字を返す。1 回だけ。 */
  async react(userId: string, workId: string, emoji: Emoji, now: number): Promise<boolean> {
    const r = await this.#db
      .prepare(
        "UPDATE deliveries SET emoji = ?, reacted_at = ? WHERE work_id = ? AND viewer_id = ? AND emoji IS NULL",
      )
      .bind(emoji, now, workId, userId)
      .run();
    return r.meta.changes === 1;
  }

  /** 自分の作品を新しい順に。届いた人数 (返した人の数) と絵文字ごとの数だけ。 */
  async mine(userId: string): Promise<MyWork[]> {
    const { results } = await this.#db
      .prepare(
        "SELECT id, kind, title, created_at FROM works WHERE user_id = ? ORDER BY created_at DESC, id DESC",
      )
      .bind(userId)
      .all<{ id: string; kind: Kind; title: string; created_at: number }>();
    const counts = await this.#db
      .prepare(
        "SELECT d.work_id, d.emoji, count(*) AS n FROM deliveries d JOIN works w ON w.id = d.work_id WHERE w.user_id = ? AND d.emoji IS NOT NULL GROUP BY d.work_id, d.emoji",
      )
      .bind(userId)
      .all<{ work_id: string; emoji: Emoji; n: number }>();
    return results.map((r) => {
      const reactions = Object.fromEntries(EMOJIS.map((e) => [e, 0])) as Record<Emoji, number>;
      let reached = 0;
      for (const c of counts.results)
        if (c.work_id === r.id) {
          reactions[c.emoji] = c.n;
          reached += c.n;
        }
      return { id: r.id, kind: r.kind, title: r.title, reached, reactions, createdAt: r.created_at };
    });
  }

  /** 持ち主だけが消せる。届け先と通報も消す。 */
  async deleteWork(userId: string, id: string): Promise<boolean> {
    const own = "work_id IN (SELECT id FROM works WHERE id = ? AND user_id = ?)";
    const res = await this.#db.batch([
      this.#db.prepare(`DELETE FROM deliveries WHERE ${own}`).bind(id, userId),
      this.#db.prepare(`DELETE FROM reports WHERE ${own}`).bind(id, userId),
      this.#db.prepare("DELETE FROM works WHERE id = ? AND user_id = ?").bind(id, userId),
    ]);
    return (res[2] as D1Result).meta.changes === 1;
  }

  /** 作者か、その作品が届いた人だけが読める。 */
  async workPhoto(
    userId: string,
    id: string,
  ): Promise<{ photo: Uint8Array<ArrayBuffer>; photoType: string } | null> {
    const row = await this.#db
      .prepare(
        "SELECT w.photo, w.photo_type FROM works w WHERE w.id = ?1 AND (w.user_id = ?2 OR EXISTS (SELECT 1 FROM deliveries d WHERE d.work_id = w.id AND d.viewer_id = ?2))",
      )
      .bind(id, userId)
      .first<{ photo: unknown; photo_type: string | null }>();
    if (row === null || row.photo === null || row.photo_type === null) return null;
    return { photo: toBytes(row.photo), photoType: row.photo_type };
  }

  /** 届いた作品だけを通報できる。3 人の通報で誰にも届かなくなる。 */
  async report(userId: string, workId: string, now: number): Promise<boolean> {
    const got = await this.#db
      .prepare(
        "SELECT 1 AS ok FROM deliveries d JOIN works w ON w.id = d.work_id WHERE d.work_id = ? AND d.viewer_id = ? AND w.user_id <> ?",
      )
      .bind(workId, userId, userId)
      .first<{ ok: number }>();
    if (got === null) return false;
    await this.#db.batch([
      this.#db
        .prepare("INSERT OR IGNORE INTO reports (work_id, user_id, created_at) VALUES (?, ?, ?)")
        .bind(workId, userId, now),
      this.#db
        .prepare("DELETE FROM deliveries WHERE work_id = ? AND viewer_id = ? AND emoji IS NULL")
        .bind(workId, userId),
      this.#db
        .prepare(
          "UPDATE works SET hidden = 1 WHERE id = ?1 AND (SELECT count(*) FROM reports WHERE work_id = ?1) >= 3",
        )
        .bind(workId),
    ]);
    return true;
  }

  /** 返さずに 24 時間たった届け先と、24 時間より前の記録を消す。 */
  async sweep(now: number) {
    await this.#db.batch([
      this.#db.prepare("DELETE FROM deliveries WHERE emoji IS NULL AND created_at <= ?").bind(now - DAY),
      this.#db.prepare("DELETE FROM actions WHERE created_at <= ?").bind(now - DAY),
    ]);
  }

  async recordAction(userId: string, action: string, now: number) {
    await this.#db
      .prepare("INSERT INTO actions (user_id, action, created_at) VALUES (?, ?, ?)")
      .bind(userId, action, now)
      .run();
  }

  async countActions(userId: string, action: string, since: number): Promise<number> {
    const row = await this.#db
      .prepare("SELECT count(*) AS n FROM actions WHERE user_id = ? AND action = ? AND created_at >= ?")
      .bind(userId, action, since)
      .first<{ n: number }>();
    return (row as { n: number }).n;
  }

  async #count(table: "clothes" | "outfits", userId: string): Promise<number> {
    const row = await this.#db
      .prepare(`SELECT count(*) AS n FROM ${table} WHERE user_id = ?`)
      .bind(userId)
      .first<{ n: number }>();
    return (row as { n: number }).n;
  }
}
