// 同意したあとの画面。下のタブで「届いた」「出す」「自分の作品」を切り替える (案 B「展示室」)。
import { useState } from "react";

export const TABS = ["届いた", "出す", "自分の作品"] as const;
export type Tab = (typeof TABS)[number];

/** 各タブの中身が受け取るもの。出したあと「自分の作品」へ移るときなどに setTab を使う。 */
export interface TabProps {
  tab: Tab;
  setTab: (t: Tab) => void;
}

function Panel({ tab }: TabProps) {
  // 中身は後の task で入れる
  return <section aria-label={tab} />;
}

export function Home() {
  const [tab, setTab] = useState<Tab>("届いた");
  return (
    <main>
      <Panel key={tab} tab={tab} setTab={setTab} />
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
