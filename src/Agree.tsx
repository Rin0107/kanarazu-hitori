// 同意の画面。初めてのときと、規約の版が上がったときに 1 回だけ出る。
import { useState } from "react";
import { api } from "./client";
import { LegalDialog, type LegalKind } from "./Legal";

export function Agree({ version, onAgreed }: { version: number; onAgreed: () => void }) {
  const [checked, setChecked] = useState(false);
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const [error, setError] = useState("");
  const agree = () => {
    setError("");
    api.agree(version).then(onAgreed, (e: unknown) => setError(e instanceof Error ? e.message : "失敗した"));
  };
  return (
    <main aria-label="同意">
      <h1>{"kanarazu-hitori"}</h1>
      <p>はじめる前に、利用規約とプライバシーポリシーを読んでください。</p>
      <p>
        <button type="button" onClick={() => setLegal("terms")}>
          利用規約
        </button>
        <button type="button" onClick={() => setLegal("privacy")}>
          プライバシーポリシー
        </button>
      </p>
      <label>
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />{" "}
        利用規約とプライバシーポリシーに同意する
      </label>
      <button type="button" disabled={!checked} onClick={agree}>
        同意してはじめる
      </button>
      {error && <p role="alert">{error}</p>}
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}
    </main>
  );
}
