// 「届いた」の画面 (案 B「展示室」)。暗い部屋で 1 点だけを照明の下の額に飾り、下に札を出す。
// 返せるのは絵文字 4 つだけ (言葉の欄はない。けなすことができない)。
// 作品の文字は JSX の文字としてだけ出す (生の HTML を差し込まない)。
import { useCallback, useEffect, useState } from "react";
import { ApiError, EMOJIS, api, workPhotoUrl, type Emoji, type GalleryWork } from "./client";

type View =
  { state: "loading" } | { state: "done"; work: GalleryWork | null } | { state: "error"; message: string };

/** 絵文字の名前。ボタンの aria-label は「<名前>を届ける」、title は名前だけ。 */
const EMOJI_NAMES: Record<Emoji, string> = { "👏": "拍手", "✨": "すてき", "💛": "好き", "🌱": "また見たい" };

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function Piece({ work }: { work: GalleryWork }) {
  if (work.kind === "image") return <img src={workPhotoUrl(work.id)} alt={work.title} />;
  return (
    <div className="paper">
      <b>{work.title}</b>
      {work.kind === "text" ? work.text : work.url}
    </div>
  );
}

function Respond({ work, onNext }: { work: GalleryWork; onNext: () => void }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Emoji | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(emoji: Emoji) {
    setBusy(true);
    setError(null);
    try {
      await api.react(work.id, emoji);
      setSent(emoji);
    } catch (e) {
      setError(message(e, "届けられませんでした。もう一度ためしてください"));
    } finally {
      setBusy(false);
    }
  }

  if (sent !== null)
    return (
      <>
        <div className="sent">
          <b>{sent}</b>
          <span>届けました</span>
        </div>
        <button type="button" onClick={onNext}>
          次の作品
        </button>
      </>
    );
  return (
    <>
      <div className="emo4" aria-label="絵文字で返す">
        {EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            aria-label={`${EMOJI_NAMES[e]}を届ける`}
            title={EMOJI_NAMES[e]}
            disabled={busy}
            onClick={() => void send(e)}
          >
            {e}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function Gallery() {
  const [view, setView] = useState<View>({ state: "loading" });

  const fetchWork = useCallback(() => {
    api.gallery().then(
      (work) => setView({ state: "done", work }),
      (e: unknown) => setView({ state: "error", message: message(e, "読み込めませんでした") }),
    );
  }, []);

  useEffect(fetchWork, [fetchWork]);

  const reload = () => {
    setView({ state: "loading" });
    fetchWork();
  };
  const again = (
    <button type="button" onClick={reload}>
      もう一度さがす
    </button>
  );

  return (
    <section aria-label="届いた">
      <div className="room">
        {view.state === "loading" && <p>さがしています…</p>}
        {view.state === "error" && (
          <>
            <p role="alert">{view.message}</p>
            {again}
          </>
        )}
        {view.state === "done" && view.work === null && (
          <>
            <p>いまは届いた作品がありません</p>
            {again}
          </>
        )}
        {view.state === "done" && view.work !== null && (
          <>
            <div className="frame">
              <Piece work={view.work} />
            </div>
            <div className="plate">{`「${view.work.title}」 · ${view.work.by}`}</div>
            <Respond key={view.work.id} work={view.work} onNext={reload} />
          </>
        )}
      </div>
    </section>
  );
}
