// 「自分の作品」の画面。作品ごとに「N人に届いた」と、1 以上の絵文字の数だけを出す。
// 誰が返したかは出さない (サーバーも数しか返さない)。タブを開くたびに読み直す。
// 作品はいつでも消せる (確かめてから。消したら届いた絵文字も消える)。
// 下に設定 (ログイン (Google)・規約・ポリシー・お問い合わせ・ログアウト・アカウントを削除)。言葉は決まった名前だけ。
import { useEffect, useState } from "react";
import { ApiError, EMOJIS, api, workPhotoUrl, type MyWork } from "./client";
import { startGoogle } from "./google";
import type { TabProps } from "./Home";
import { LegalDialog, type LegalKind } from "./Legal";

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

/** お問い合わせ。送る欄は、問い合わせの受け先 (持ち主の許可が要る) ができるまで置かない。 */
function ContactDialog({ onClose }: { onClose: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="お問い合わせ" className="dialog">
      <div className="dialog-body">
        <h2>お問い合わせ</h2>
        <p>準備中です</p>
        <button type="button" onClick={onClose}>
          閉じる
        </button>
      </div>
    </div>
  );
}

function Settings({ onOut }: { onOut: () => void }) {
  const [open, setOpen] = useState<LegalKind | "contact" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = () => setOpen(null);
  // パスキーのころの人だけ「Google をつなぐ」(ログインは Google だけ、2026-12-09)。読めなければ出さない
  const [linked, setLinked] = useState(true);
  useEffect(() => {
    api.googleLinked().then(setLinked, () => setLinked(true));
  }, []);
  const link = () => {
    setError(null);
    startGoogle().catch((e: unknown) => setError(message(e, "Google の画面へ移れませんでした")));
  };
  // 消せなかったら、消えたように見せない (はじめの画面へ移らず、理由を出す)
  const deleteAccount = () => {
    if (!confirm("アカウントと、出した作品・届いた絵文字を全部消しますか?")) return;
    setError(null);
    api
      .deleteAccount()
      .then(onOut, (e: unknown) =>
        setError(message(e, "アカウントを削除できませんでした。もう一度ためしてください")),
      );
  };
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div aria-label="設定" className="settings">
        {linked ? (
          <div className="set-row">
            <span>ログイン</span>
            <span>Google でログイン中</span>
          </div>
        ) : (
          <button type="button" onClick={link}>
            Google をつなぐ
          </button>
        )}
        <button type="button" onClick={() => setOpen("terms")}>
          利用規約
        </button>
        <button type="button" onClick={() => setOpen("privacy")}>
          プライバシーポリシー
        </button>
        <button type="button" onClick={() => setOpen("contact")}>
          お問い合わせ
        </button>
        <button type="button" onClick={() => api.logout().then(onOut, onOut)}>
          ログアウト
        </button>
        <button type="button" className="danger" onClick={deleteAccount}>
          アカウントを削除
        </button>
      </div>
      {open === "contact" && <ContactDialog onClose={close} />}
      {(open === "terms" || open === "privacy") && <LegalDialog kind={open} onClose={close} />}
    </>
  );
}

export function MyWorks({ setTab, onOut }: TabProps & { onOut: () => void }) {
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
      <Settings onOut={onOut} />
    </section>
  );
}
