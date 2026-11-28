// 「出す」の画面。種類 (絵・文章・URL) を選び、題と中身を入れて出す (体験の核 1)。
// 個人が分かること (src/pii.ts) は端末でも止める。サーバー (src/worker/api.ts) も同じ関数で止める。
import { useState, type FormEvent } from "react";
import { ApiError, api, type NewWork } from "./client";
import type { TabProps } from "./Home";
import { findPersonalInfo } from "./pii";

type Kind = "image" | "text" | "url";
const KINDS: { value: Kind; label: string }[] = [
  { value: "image", label: "絵" },
  { value: "text", label: "文章" },
  { value: "url", label: "URL" },
];

function isHttps(s: string): boolean {
  try {
    return new URL(s).protocol === "https:";
  } catch {
    return false;
  }
}

export function PostForm({ setTab }: TabProps) {
  const [kind, setKind] = useState<Kind>("image");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const body = kind === "text" ? text : kind === "url" ? url : "";
  // 絵は次の task。いまは押せない
  const ready = kind !== "image" && title.trim() !== "" && body.trim() !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    const t = title.trim();
    let work: NewWork;
    if (kind === "url") {
      const u = url.trim();
      if (!isHttps(u)) {
        setError("URL は https:// で始まるものだけ");
        return;
      }
      work = { kind: "url", title: t, url: u };
    } else {
      work = { kind: "text", title: t, text: text.trim() };
    }
    const found = findPersonalInfo(t) ?? (work.kind === "text" ? findPersonalInfo(work.text) : null);
    if (found) {
      setError(`個人が分かることは書けません (${found})`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post(work);
      setTitle("");
      setText("");
      setUrl("");
      setTab("自分の作品");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "出せませんでした。もう一度ためしてください");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="出す">
      <form className="post" noValidate onSubmit={(e) => void submit(e)}>
        <fieldset aria-label="種類">
          {KINDS.map((k) => (
            <label key={k.value}>
              <input
                type="radio"
                name="kind"
                value={k.value}
                checked={kind === k.value}
                onChange={() => {
                  setKind(k.value);
                  setError(null);
                }}
              />{" "}
              {k.label}
            </label>
          ))}
        </fieldset>
        <input aria-label="題" maxLength={20} value={title} onChange={(e) => setTitle(e.target.value)} />
        {kind === "text" && (
          <textarea
            aria-label="文章"
            maxLength={400}
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        )}
        {kind === "url" && (
          <input
            type="url"
            aria-label="URL"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        )}
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={!ready || busy}>
          出す
        </button>
      </form>
    </section>
  );
}
