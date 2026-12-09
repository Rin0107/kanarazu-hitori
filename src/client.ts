// サーバー (/api/) との通信。答えは zod で検査してから使う。
// ログイン (src/google.ts) のあとは Cookie (HttpOnly) が自動で付くので、ここでは何も持たない。
import { z } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const ErrorBody = z.object({ error: z.string() });

export async function call<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method: init?.method ?? "GET",
    credentials: "same-origin",
    headers: init?.body === undefined ? {} : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  // 答えが JSON でなければ (Worker の外の失敗など)、状態の番号だけを伝える
  const body: unknown = await res.json().catch(() => ({ error: `失敗した (${res.status})` }));
  if (!res.ok) {
    const e = ErrorBody.safeParse(body);
    throw new ApiError(res.status, e.success ? e.data.error : "答えの形が違う");
  }
  return schema.parse(body);
}

export const ClothingSchema = z.object({
  id: z.string(),
  kind: z.string(),
  warmth: z.number(),
  label: z.string(),
  createdAt: z.number(),
});
export type Clothing = z.infer<typeof ClothingSchema>;

export const OutfitSchema = z.object({
  id: z.string(),
  wornOn: z.string(),
  tempMax: z.number(),
  tempMin: z.number(),
  humidity: z.number(),
  precip: z.number(),
  itemIds: z.array(z.string()),
});
export type Outfit = z.infer<typeof OutfitSchema>;

export const EMOJIS = ["👏", "✨", "💛", "🌱"] as const;
export type Emoji = (typeof EMOJIS)[number];

const WorkKind = z.enum(["image", "text", "url"]);

// 届いた作品。作者は呼び名 (by) だけで、利用者 ID は来ない (知らない欄があれば投げる)
export const GalleryWorkSchema = z.strictObject({
  id: z.string(),
  kind: WorkKind,
  title: z.string(),
  text: z.string().nullable(),
  url: z.string().nullable(),
  by: z.string(),
  createdAt: z.number(),
});
export type GalleryWork = z.infer<typeof GalleryWorkSchema>;

// 自分の作品。届いた人数と、絵文字ごとの数
export const MyWorkSchema = z.strictObject({
  id: z.string(),
  kind: WorkKind,
  title: z.string(),
  reached: z.number(),
  reactions: z.strictObject({ "👏": z.number(), "✨": z.number(), "💛": z.number(), "🌱": z.number() }),
  createdAt: z.number(),
});
export type MyWork = z.infer<typeof MyWorkSchema>;

export type NewWork =
  | { kind: "text"; title: string; text: string }
  | { kind: "url"; title: string; url: string }
  | { kind: "image"; title: string; photo: string };

const ProfileSchema = z.object({ agreedVersion: z.number(), termsVersion: z.number(), nickname: z.string() });

const Ok = z.object({ ok: z.literal(true) });
const Created = z.object({ id: z.string() });

export const api = {
  me: () => call("me", z.object({ signedIn: z.literal(true) })),
  /** Google がつながっているか (パスキーのころの人は false) */
  googleLinked: () => call("auth/google", z.object({ linked: z.boolean() })).then((r) => r.linked),
  logout: () => call("auth/logout", Ok, { method: "POST" }),
  deleteAccount: () => call("account", Ok, { method: "DELETE" }),
  clothes: async () => (await call("clothes", z.object({ clothes: z.array(ClothingSchema) }))).clothes,
  addClothing: (c: { kind: string; warmth: number; label: string; photo: string }) =>
    call("clothes", Created, { method: "POST", body: c }),
  deleteClothing: (id: string) => call(`clothes/${encodeURIComponent(id)}`, Ok, { method: "DELETE" }),
  outfits: async () => (await call("outfits", z.object({ outfits: z.array(OutfitSchema) }))).outfits,
  addOutfit: (o: Omit<Outfit, "id">) => call("outfits", Created, { method: "POST", body: o }),
  photoUrl: (id: string) => `/api/clothes/${encodeURIComponent(id)}/photo`,
  profile: () => call("profile", ProfileSchema),
  agree: (version: number) => call("agree", Ok, { method: "POST", body: { version } }),
  post: (w: NewWork) => call("works", Created, { method: "POST", body: w }),
  gallery: async () => (await call("gallery", z.object({ work: GalleryWorkSchema.nullable() }))).work,
  react: (id: string, emoji: Emoji) =>
    call(`gallery/${encodeURIComponent(id)}/react`, Ok, { method: "POST", body: { emoji } }),
  report: (id: string) => call(`gallery/${encodeURIComponent(id)}/report`, Ok, { method: "POST" }),
  works: async () => (await call("works", z.object({ works: z.array(MyWorkSchema) }))).works,
  deleteWork: (id: string) => call(`works/${encodeURIComponent(id)}`, Ok, { method: "DELETE" }),
};

export const workPhotoUrl = (id: string) => `/api/works/${encodeURIComponent(id)}/photo`;
