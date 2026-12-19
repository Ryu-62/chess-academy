# CHESS ACADEMY
[English](README.md) · [セキュリティ方針](SECURITY.md)

日本語でチェスを学べる、全8章・48講の学習アプリです。解説を読みながら盤面で手を確かめ、対局で迷った局面を自分の復習問題にできます。ブラウザとWindowsデスクトップで教材と学習ロジックを共有しています。

![第1講の盤面と解説](docs/screenshots/v03-wine/board.png)

## 学習の流れ

1. **講義**　手順を前後に送り、盤を反転しながら駒の動きを確認します。
2. **演習**　基本演習と応用実習を終え、理解度確認に全問回答して80%以上の得点で修了します。各章の最後には章末試験があります。
3. **実戦**　Stockfishとの対局を保存し、重要な局面で候補手と読み筋を比較します。
4. **復習**　演習の誤答やヒントを使った問題、棋譜から選んだ局面を解き直します。

| 学習ホーム | 棋譜分析 |
| --- | --- |
| ![学習ホーム](docs/screenshots/v03-wine/home.png) | ![Stockfishの3候補と評価値](docs/screenshots/v03-wine/analysis.png) |

画面はテスト用データで撮影したWindows版の実行例です。撮影にはWineを使用しました。

## 設計と実装

- React、TypeScript、Viteで教材、盤面、採点画面を構成しています。chess.jsで合法手を確認し、課題ごとの条件に照らして採点します。
- Stockfish 19 liteのWebAssembly版をWeb Workerで実行します。局面を変更したときは探索を中断して、前の結果が新しい局面に混ざるのを防ぎます。
- DexieとIndexedDBで学習状況と棋譜を端末に保存します。JSONの復元時は内容を検査し、トランザクション内で記録を置き換えます。
- Electron版は固定オリジンから同梱資産を読み込みます。レンダラーのサンドボックスとコンテキスト分離を有効にし、アプリ外への通信を制限しています。

[全48講の教材構成と演習数](docs/CONTENT_STATUS.md)

## ローカルで試す

Node.js 24 と npm を用意し、プロジェクト直下で実行します。

```sh
npm ci
npm run dev
```

起動ログのローカルURLを開き、「講義を始める」を選びます。初回の依存関係取得にはインターネット接続が必要です。ブラウザ版のオフライン動作を試す場合は、次の本番ビルドを開き、「設定」でオフライン教材を準備してください。

```sh
npm run build
npm exec -- vite preview --host 127.0.0.1 --port 4173
```

[Windows版のビルド方法と検証範囲](docs/WINDOWS_BUILD.md)

## テスト

```sh
npm run typecheck
npm run lint
npm run check:content
npm test
npx playwright install chromium
npm run test:e2e -- --workers=1
```

教材中の局面と手順、終局判定、全講の進行、誤答からの復習、棋譜分析、保存と復元を検証しています。反復・50手ルールの事前申告や、任意の閉塞局面でメイトが可能かを完全探索する判定には対応していません。

## 学習データの扱い

学習履歴や棋譜は端末内に保存されます。バックアップJSONには学習ノートや提出した棋譜も入ります。棋譜のヘッダーには対局者名や開催地が含まれる場合があります。動作例を共有するときはテスト用の棋譜を使ってください。進行中の対局と表示設定はバックアップの対象外です。

## 使用素材とライセンス

- Stockfish.js 19.0.1 はGPLv3で配布されています。起動・ビルド時にnpmパッケージからエンジンとライセンスを用意します。[対応ソース](https://github.com/nmrugg/stockfish.js/tree/v19.0.1)
- 駒の表示にはDejaVuのチェス記号を使っています。[フォントのライセンス](public/fonts/LICENSE.txt)
- ホーム画面のチェス盤はBlenderでレンダリングしました。[生成スクリプト](scripts/render-cover.py)

## プロジェクトのライセンス

本プロジェクト独自のコードと教材には [GNU GPL バージョン3のみ](LICENSE) を適用します。第三者のライブラリや素材にはそれぞれのライセンスが適用されます。

Windows 0.4.0 は起動時に GitHub Releases で更新を確認します。[初回の導入と通信を止める方法](docs/WINDOWS_BUILD.md)
