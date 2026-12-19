# Windowsデスクトップ版

Windows 11 x64 を対象としたElectronアプリです。教材、フォント、StockfishのWorkerとWASMをインストーラーに同梱します。

## ビルド

Node.js 24、Python 3.11以降、NSIS 3、[Electron 45.6.1 の公式Windows x64 ZIP](https://github.com/electron/electron/releases/tag/v45.6.1) を用意します。ZIPをプロジェクトの親ディレクトリに置き、makensisを実行できる環境で次を実行します。

```sh
npm ci
npm run build
python3 scripts/windows.py --electron ../electron-v45.6.1-win32-x64.zip
```

ビルドスクリプトはElectronのSHA256を検査し、releaseディレクトリにインストーラーと照合値を作成します。バイナリを配布する場合は、同じ場所にStockfish.js 19.0.1の対応ソースを stockfish-source.tar.gz として用意してください。未署名のインストーラーはSmartScreenの警告対象になることがあります。

## 動作検証

旧版（0.3系）をWineで起動して全48講の進行と修了、両手番のCPU対局、解析、復習、JSONの書き出しと復元を確認しました。外部ネットワークを切った仮想環境でも、圧縮版のインストール、初回起動、演習、実エンジンの応手、同一版の上書きとアンインストール時の記録保持を確認しました。Windows実機の表示倍率、対話式セットアップ、異なるバージョンからの更新は未検証です。

## Windows 0.4.0 からの更新

旧版は更新確認に対応していません。「設定」で記録を書き出してアプリを閉じ、初回だけ ChessAcademy-Setup-x64.exe を実行してください。旧版をアンインストールする必要はありません。起動には更新されたデスクトップまたはスタートメニューのショートカットを使います。古いタスクバーのピンは旧版を指す場合があります。

起動後にメインプロセスが GitHub Releases の最新正式版の windows-x64.json を確認します。プレリリースのみの場合、更新はありません。オフラインや照合失敗時も現在のアプリで学習できます。通信を止めたい場合はショートカットのリンク先の末尾に半角スペースと --offline を追加します。

署名とファイルの照合が成功すると、新版を %LOCALAPPDATA%\Programs\ChessAcademy\app-バージョン に展開します。ホームで未操作かつ最前面なら再起動し、学習中は次にショートカットを開くまで切り替えません。記録は共通の %APPDATA%\ChessAcademy に保存します。起動できない場合は前のフォルダの ChessAcademy.exe を --offline 付きで起動できます。旧版は自動削除されません。古いアンインストーラーを直接実行するとショートカットが消える場合があります。

## リリース担当者向け

1. package.json、package-lock.json、desktop/package.json の版を上げてビルドします。公開済みの版は再利用しません。
2. node --test tests/updates.mjs を実行します。秘密鍵をリポジトリ外で管理し、ACADEMY_SIGNING_KEY にそのファイルのパスを指定して node scripts/sign-update.cjs を実行します。公開鍵は desktop/update.pub に固定されています。鍵紛失時は新しい公開鍵を含む手動更新が必要です。
3. vX.Y.Z のタグでインストーラー、windows-x64.json、SHA256SUMS.txt、対応ソースを添付します。Windows実機で旧版からの更新・復元・切断時の起動を試験した後に、正式版として Latest に指定してください。署名は更新情報用で、Windows の Authenticode 署名はありません。
