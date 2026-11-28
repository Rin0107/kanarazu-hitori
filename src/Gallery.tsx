// 「届いた」の画面 (案 B「展示室」)。暗い部屋で 1 点だけを照明の下の額に飾り、下に札を出す。
// 作品の文字は JSX の文字としてだけ出す (生の HTML を差し込まない)。
import { useCallback, useEffect, useState } from "react";
import { ApiError, api, workPhotoUrl, type GalleryWork } from "./client";

type View =
  { state: "loading" } | { state: "done"; work: GalleryWork | null } | { state: "error"; message: string };

function Piece({ work }: { work: GalleryWork }) {
  if (work.kind === "image") return <img src={workPhotoUrl(work.id)} alt={work.title} />;
  return (
    <div className="paper">
      <b>{work.title}</b>
      {work.kind === "text" ? work.text : work.url}
    </div>
  );
}

export function Gallery() {
  const [view, setView] = useState<View>({ state: "loading" });

  const fetchWork = useCallback(() => {
    api.gallery().then(
      (work) => setView({ state: "done", work }),
      (e: unknown) =>
        setView({ state: "error", message: e instanceof ApiError ? e.message : "読み込めませんでした" }),
    );
  }, []);

  useEffect(fetchWork, [fetchWork]);

  const again = (
    <button
      type="button"
      onClick={() => {
        setView({ state: "loading" });
        fetchWork();
      }}
    >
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
          </>
        )}
      </div>
    </section>
  );
}
