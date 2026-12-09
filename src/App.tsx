// 画面の入口。ログインの前は Welcome、ログインしたら同意の版を見て Agree か Home。
import { useEffect, useState } from "react";
import { Agree } from "./Agree";
import { api, ApiError } from "./client";
import { Home } from "./Home";
import { LegalDialog, type LegalKind } from "./Legal";
import { finishGoogle, startGoogle } from "./google";

function message(e: unknown): string {
  return e instanceof Error ? e.message : "失敗した";
}

export function App() {
  const [state, setState] = useState<"loading" | "out" | "in">("loading");
  const [loginError, setLoginError] = useState("");
  useEffect(() => {
    const check = () =>
      api.me().then(
        () => setState("in"),
        () => setState("out"),
      );
    // Google から戻ったところなら、先にログインを済ませる
    finishGoogle().then(check, (e: unknown) => {
      setLoginError(message(e));
      void check();
    });
  }, []);
  if (state === "loading") return <main aria-busy="true" />;
  return state === "in" ? <SignedIn onOut={() => setState("out")} /> : <Welcome initialError={loginError} />;
}

/** ログインしたあと。同意した版が今の版より古ければ、同意の画面を出す。 */
function SignedIn({ onOut }: { onOut: () => void }) {
  const [terms, setTerms] = useState<{ agreed: boolean; version: number } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    api.profile().then(
      (p) => setTerms({ agreed: p.agreedVersion >= p.termsVersion, version: p.termsVersion }),
      (e: unknown) => (e instanceof ApiError && e.status === 401 ? onOut() : setError(message(e))),
    );
  }, [onOut, attempt]);
  if (error)
    return (
      <main>
        <p role="alert">{error}</p>
        <button
          type="button"
          onClick={() => {
            setError("");
            setAttempt((n) => n + 1);
          }}
        >
          もう一度読み込む
        </button>
        <button type="button" onClick={onOut}>
          はじめの画面に戻る
        </button>
      </main>
    );
  if (terms === null) return <main aria-busy="true" />;
  return terms.agreed ? (
    <Home onOut={onOut} />
  ) : (
    <Agree version={terms.version} onAgreed={() => setTerms({ ...terms, agreed: true })} />
  );
}

function Welcome({ initialError }: { initialError: string }) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const google = () => {
    setError("");
    setBusy(true);
    startGoogle().catch((e: unknown) => {
      setError(message(e));
      setBusy(false);
    });
  };
  return (
    <main>
      <h1>{"kanarazu-hitori"}</h1>
      {/* prettier-ignore */}
      <p data-testid="goal">{"規約に同意して Google で始め、届いた誰かの作品を展示室で 1 点見て絵文字を 1 つ返すと、自分の作品が 1 人に回る。自分の作品ごとに何人に届いたかと絵文字の数が見える。個人が分かることは端末とサーバーの両方で止める"}</p>
      <p>ログインは Google だけ。パスワードはなく、メールアドレスも名前も受け取りません。</p>
      {/* ログインは Google だけ (持ち主の決定 2026-12-09)。はじめての人も前からの人も同じボタン */}
      <button type="button" disabled={busy} onClick={google}>
        Google ではじめる
      </button>
      {error && <p role="alert">{error}</p>}
      <p>
        <button type="button" onClick={() => setLegal("terms")}>
          利用規約
        </button>
        <button type="button" onClick={() => setLegal("privacy")}>
          プライバシーポリシー
        </button>
      </p>
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}
    </main>
  );
}
