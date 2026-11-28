// 「自分の作品」の画面。作品ごとに「N人に届いた」と、1 以上の絵文字の数だけを出す。
// 誰が返したかは出さない (サーバーも数しか返さない)。タブを開くたびに読み直す。
// 作品はいつでも消せる (確かめてから。消したら届いた絵文字も消える)。
import { useEffect, useState } from "react";
import { ApiError, EMOJIS, api, workPhotoUrl, type MyWork } from "./client";
import type { TabProps } from "./Home";

type View = { state: "loading" } | { state: "done"; works: MyWork[] } | { state: "error"; message: string };

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function Row({ work, onDelete }: { work: MyWork; onDelete: () => void }) {
  return (
    <li data-id={work.id} className="work-row">
      <div className="thumb">
        {work.kind === "image" ? <img src={workPhotoUrl(work.id)} alt="" /> : work.title}
      </div>
      <div>
        <div className="t">{work.title}</div>
        <div className="n">{work.reached === 0 ? "まだ届いていません" : `${work.reached}人に届いた`}</div>
        <div className="rx">
          {EMOJIS.filter((e) => work.reactions[e] > 0).map((e) => (
            <span key={e}>{`${e} ${work.reactions[e]}`}</span>
          ))}
        </div>
      </div>
      <button type="button" className="del" onClick={onDelete}>
        消す
      </button>
    </li>
  );
}

export function MyWorks({ setTab }: TabProps) {
  const [view, setView] = useState<View>({ state: "loading" });
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    api.works().then(
      (works) => setView({ state: "done", works }),
      (e: unknown) => setView({ state: "error", message: message(e, "読み込めませんでした") }),
    );
  }, []);

  async function remove(id: string) {
    if (!confirm("この作品を消しますか? 届いた絵文字も消えます")) return;
    setDeleteError(null);
    try {
      await api.deleteWork(id);
      setView((v) => (v.state === "done" ? { state: "done", works: v.works.filter((w) => w.id !== id) } : v));
    } catch (e) {
      setDeleteError(message(e, "消せませんでした。もう一度ためしてください"));
    }
  }

  return (
    <section aria-label="自分の作品">
      {deleteError && <p role="alert">{deleteError}</p>}
      {view.state === "loading" && <p>読み込んでいます…</p>}
      {view.state === "error" && <p role="alert">{view.message}</p>}
      {view.state === "done" && view.works.length === 0 && (
        <>
          <p>まだ作品がありません</p>
          <button type="button" onClick={() => setTab("出す")}>
            作品を出す
          </button>
        </>
      )}
      {view.state === "done" && view.works.length > 0 && (
        <ul aria-label="作品" className="works">
          {view.works.map((w) => (
            <Row key={w.id} work={w} onDelete={() => void remove(w.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}
