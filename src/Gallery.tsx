// 「届いた」の画面 (案 B「展示室」)。暗い部屋で 1 点だけを照明の下の額に飾り、下に札を出す。
// 返せるのは絵文字 4 つだけ (言葉の欄はない。けなすことができない)。
// 作品の文字は JSX の文字としてだけ出す (生の HTML を差し込まない)。
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, EMOJIS, api, workPhotoUrl, type Emoji, type GalleryWork } from "./client";

type View =
  { state: "loading" } | { state: "done"; work: GalleryWork | null } | { state: "error"; message: string };

/** 絵文字の名前。ボタンの aria-label は「<名前>を届ける」、title は名前だけ。 */
const EMOJI_NAMES: Record<Emoji, string> = { "👏": "拍手", "✨": "すてき", "💛": "好き", "🌱": "また見たい" };

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** URL の作品の行き先のホスト名。https の URL だけ。それ以外は空 (開けない・URL の文字を出さない)。 */
function httpsHost(url: string | null): string {
  let host = "";
  try {
    const u = new URL(url ?? "");
    if (u.protocol === "https:") host = u.hostname;
  } catch {
    // URL として読めない: 開かない
  }
  return host;
}

function Piece({ work }: { work: GalleryWork }) {
  if (work.kind === "image") return <img src={workPhotoUrl(work.id)} alt={work.title} />;
  return (
    <div className="paper">
      <b>{work.title}</b>
      {work.kind === "text" ? work.text : httpsHost(work.url)}
    </div>
  );
}

/** 外のページへ移る前の確かめ。行き先の URL を全部見せる。 */
function LeaveDialog({ url, onClose }: { url: string; onClose: () => void }) {
  const go = () => {
    window.open(url, "_blank", "noopener,noreferrer");
    onClose();
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="外のページに移ります" className="dialog">
      <div className="dialog-body">
        <h2>外のページに移ります</h2>
        <p>
          <code className="leave-url">{url}</code>
        </p>
        <button type="button" onClick={go}>
          開く
        </button>
        <button type="button" onClick={onClose}>
          やめる
        </button>
      </div>
    </div>
  );
}

/** URL の作品の「開く」。https のときだけ置く。リンク (a) は置かない。 */
function OpenUrl({ url }: { url: string }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAsking(true)}>
        開く
      </button>
      {asking && <LeaveDialog url={url} onClose={() => setAsking(false)} />}
    </>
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

/** 部屋の右上の「その他」(⋯)。押すと小さなメニュー (通報する)。外を押すと閉じる。 */
function More({ work, onReported }: { work: GalleryWork; onReported: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (box.current && e.target instanceof Node && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("click", outside);
    return () => document.removeEventListener("click", outside);
  }, [open]);

  async function report() {
    setOpen(false);
    if (!confirm("この作品を通報しますか?")) return;
    setError(null);
    try {
      await api.report(work.id);
    } catch (e) {
      // 送れなかった: 読み直さずにこの作品を残し、理由を出す (もう一度通報できる)
      setError(message(e, "通報できませんでした。もう一度ためしてください"));
      return;
    }
    onReported();
  }

  return (
    <div className="more" ref={box}>
      <button
        type="button"
        aria-label="その他"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        ⋯
      </button>
      {open && (
        <div role="menu" aria-label="作品のメニュー" className="menu">
          <button type="button" role="menuitem" onClick={() => void report()}>
            通報する
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="menu">
          {error}
        </p>
      )}
    </div>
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
            <More key={`more-${view.work.id}`} work={view.work} onReported={reload} />
            <div className="frame">
              <Piece work={view.work} />
            </div>
            <div className="plate">{`「${view.work.title}」 · ${view.work.by}`}</div>
            {view.work.kind === "url" && view.work.url !== null && httpsHost(view.work.url) !== "" && (
              <OpenUrl key={view.work.id} url={view.work.url} />
            )}
            <Respond key={view.work.id} work={view.work} onNext={reload} />
          </>
        )}
      </div>
    </section>
  );
}
