// 同意したあとの画面。下のタブで「届いた」「出す」「自分の作品」を切り替える (案 B「展示室」)。
import { useState } from "react";
import { api } from "./client";
import { Gallery } from "./Gallery";
import { MyWorks } from "./MyWorks";
import { PostForm } from "./PostForm";

export const TABS = ["届いた", "出す", "自分の作品"] as const;
export type Tab = (typeof TABS)[number];

/** 各タブの中身が受け取るもの。出したあと「自分の作品」へ移るときなどに setTab を使う。 */
export interface TabProps {
  tab: Tab;
  setTab: (t: Tab) => void;
}

function Panel(props: TabProps & { onOut: () => void }) {
  if (props.tab === "届いた") return <Gallery />;
  if (props.tab === "出す") return <PostForm tab={props.tab} setTab={props.setTab} />;
  return <MyWorks {...props} />;
}

export function Home({ onOut }: { onOut: () => void }) {
  const [tab, setTab] = useState<Tab>("届いた");
  return (
    <main>
      <Panel key={tab} tab={tab} setTab={setTab} onOut={onOut} />
      {/* ログアウトとアカウントの削除は「自分の作品」の下の設定にもある。ここのものは、外すときに tests/unit/home.test.tsx も直す (別の task)。
          服の書き出し (/api/export) は服の画面と一緒に外した (サーバーの片付けは別の task) */}
      <footer>
        <button type="button" onClick={() => api.logout().then(onOut, onOut)}>
          ログアウト
        </button>
        <button
          type="button"
          onClick={() => {
            if (confirm("アカウントと全データを消します。よろしいですか?"))
              api.deleteAccount().then(onOut, onOut);
          }}
        >
          アカウントと全データを消す
        </button>
      </footer>
      <nav aria-label="画面" className="tabs">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            aria-current={t === tab ? "page" : undefined}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>
    </main>
  );
}
