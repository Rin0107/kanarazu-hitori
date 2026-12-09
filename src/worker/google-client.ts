// Google の OAuth クライアント ID。公開してよい値 (ブラウザの URL にも出る)。秘密ではない。client secret は使わない・置かない。
// 持ち主が Google Cloud で「ウェブ アプリケーション」のクライアントを作り、その ID をここに書く (README の「Google のログイン」)。
// 空のあいだは Google のログインは 503 (「準備ができていない」)。手元の確認では Worker の vars の GOOGLE_CLIENT_ID が先に効く。
// wk deploy は本番の Worker の vars を ORIGIN だけにするので、本番の値はこのファイルで渡す。
export const GOOGLE_CLIENT_ID = "";
