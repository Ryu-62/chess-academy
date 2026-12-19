# Security and privacy / セキュリティとプライバシー

## Reporting a vulnerability

Use **Security → Advisories → Report a vulnerability** on GitHub when available. If private reporting is unavailable, open a public issue requesting a private contact channel. Keep technical details private until a channel is established.

Include the version, platform, affected feature, expected and observed behavior, and minimal steps using synthetic data. Avoid sharing raw logs, full backups, private game records, credentials or screenshots that identify a person.

## Local data and builds

- The browser stores data in the current browser profile. On Windows, the desktop app uses `%APPDATA%\ChessAcademy`. Removing the application leaves learning records in the user profile.
- JSON exports are readable text. They can contain study notes, submitted games, names, events and locations. Keep them outside the source tree. Export a copy before importing a replacement.
- Diagnostic logs may include local paths. Review and redact them before sharing. For a sample game, use fictional names and a short move sequence.
- Keep credentials out of the client and all `VITE_` variables. Files under `public/` are served by the web app. Use a clean checkout for builds and inspect the output before redistribution.
- Review dependency updates with `npm audit`. Check Electron advisories separately because the Windows runtime is downloaded outside npm. Verify the official archive against the pinned checksum in `scripts/windows.py`.

## 脆弱性の報告

GitHubで利用できる場合は **Security → Advisories → Report a vulnerability** から非公開で報告してください。利用できない場合は、公開Issueで非公開の連絡手段を依頼し、詳細は連絡手段を確保してから共有してください。

対象バージョン、OS、該当機能、期待した動作、実際の動作、架空のデータで再現できる手順を記載してください。ログや画面に含まれるユーザー名、ファイルパス、認証情報を取り除いてください。

## データの取り扱い

Windows版は `%APPDATA%\ChessAcademy` に記録を保存し、アンインストール後も保持します。ブラウザ版はブラウザのプロファイルに保存します。JSONは平文で、ノートや棋譜の対局者名・大会名・開催地を含む場合があります。ソースツリーの外で管理し、復元する前に現在の記録を書き出してください。

Web版の `public/` に置いたファイルや、クライアントから参照した `VITE_` 環境変数は閲覧者に見えます。配布前にクリーンな環境でビルドし、同梱ファイルを確認してください。

## Windows updates / Windows の更新

Starting with 0.4.0, the packaged Windows main process contacts GitHub Releases and its asset hosts on startup. GitHub can see request metadata including your IP address. No learning records are sent. Use --offline to skip checks. Updates require an Ed25519 signature over version, size and SHA-256, verified against the bundled public key. See [Windows notes](docs/WINDOWS_BUILD.md).

Windows 0.4.0 以降は起動時に GitHub Releases に接続します。接続先には IP アドレスなどが伝わります。学習内容や棋譜は送信しません。更新を確認せずに起動するには --offline を指定してください。
