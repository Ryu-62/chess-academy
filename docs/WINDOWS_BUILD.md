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

Windows版をWineで起動して全48講の進行と修了、両手番のCPU対局、解析、復習、JSONの書き出しと復元を確認しました。外部ネットワークを切った仮想環境でも、圧縮版のインストール、初回起動、演習、実エンジンの応手、同一版の上書きとアンインストール時の記録保持を確認しました。Windows実機の表示倍率、対話式セットアップ、異なるバージョンからの更新は未検証です。
