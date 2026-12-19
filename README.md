# Chess Academy

[日本語のREADME](README.ja.md) · [Security and privacy](SECURITY.md)

Chess Academy is a Japanese-language chess course for the browser and Windows. Learn a pattern on the board, try it against Stockfish, then turn a position from your own game into a review exercise. The lessons and engine run locally.

![Lesson one showing an interactive board alongside a Japanese explanation of board coordinates](docs/screenshots/v03-wine/board.png)

## From a lesson to a game

1. **Explore the board.** Step through an example, flip the board, or play a different continuation. Move pieces by clicking, dragging, or using the keyboard.
2. **Check your understanding.** Each of the 48 lessons has basic and applied exercises. Complete them, answer every assessment question and score at least 80% to finish the lesson. Each of the eight chapters ends with an exam.
3. **Compare your decisions.** Play either side against Stockfish, reopen the game and inspect three candidate lines where available.
4. **Practise again.** Revisit mistakes and positions where you needed a hint. Save a position from your analysis to practise it later.

| Learning dashboard | Analysis of a saved game |
| --- | --- |
| ![Course dashboard](docs/screenshots/v03-wine/home.png) | ![Three candidate lines from Stockfish](docs/screenshots/v03-wine/analysis.png) |

Screenshots show the Windows application running under Wine with test data. [Curriculum and exercise counts in Japanese](docs/CONTENT_STATUS.md)

## Run locally

Use Node.js 24 and npm. The initial installation downloads dependencies, including the engine. No account or API key is required.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Choose **講義を始める** to start the first lesson or **CPU対局** to play a game. The interface and course material are in Japanese.

For offline browser use, run a production build and open the preview. Choose **設定 → オフライン教材を準備・更新** while connected, wait for confirmation, then reopen the same URL in the same browser profile.

```sh
npm run build
npm exec -- vite preview --host 127.0.0.1 --port 4173
```

The Electron build packages the lessons, fonts, engine and WebAssembly files for offline use from first launch. [Windows build and test notes](docs/WINDOWS_BUILD.md)

## How it works

- React and TypeScript share one course and board implementation across the web and desktop versions. The board uses chess.js to validate legal moves. Exercise grading also checks the task’s constraints.
- Stockfish 19 lite runs in a Web Worker. Cancelling analysis terminates the worker. Saved games retain the engine results for later review.
- Dexie stores progress, attempts, games and review items in IndexedDB. JSON imports are validated before a transaction replaces the existing records. A game in progress and display preferences use local storage.
- Electron serves packaged files from a fixed application origin. The renderer runs in a sandbox with context isolation and no Node.js access.

## Verify changes

```sh
npm run typecheck
npm run lint
npm run check:content
npm test
npx playwright install chromium
npm run test:e2e -- --workers=1
```

The tests exercise lesson positions, move sequences, grading, game outcomes, full course progression and offline play. For a course correction, include the lesson number, a test position, the move you tried and the expected result. Use fictional player names and remove personal annotations.

The rules engine handles repetition and move-count claims on positions already reached. It does not exhaustively prove whether mate is possible in every blocked position. Windows hardware testing remains pending.

## Components and credits

- [Stockfish.js 19.0.1](https://github.com/nmrugg/stockfish.js/tree/v19.0.1) is licensed under GPLv3. The build copies the engine and its license from the pinned npm package. Distributors must provide the corresponding source under its license.
- Chess glyphs use [DejaVu](public/fonts/LICENSE.txt).
- The home screen image was rendered with [Blender](scripts/render-cover.py).

## License

Original code and course materials are licensed under the [GNU General Public License version 3 only](LICENSE). Third-party components retain their respective licenses.

Windows 0.4.0 checks GitHub Releases at startup. Use --offline to skip checks. See [update details](docs/WINDOWS_BUILD.md).
