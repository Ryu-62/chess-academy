import { Chess } from 'chess.js'
import type { Criterion } from './seminars'
// Two unseen positions per chapter; an unsuccessful sitting switches the form.
const rows = [
  [
    '6k1/8/8/8/8/2p5/8/2R4K w - - 0 1',
    'Rxc3',
    'capture',
    'ルークの通り道を調べ、c3 の敵を取る。',
    'c2 が空いているので c3 まで進める。',
  ],
  [
    '7k/8/8/8/2p5/3P4/8/K7 w - - 0 1',
    'dxc4',
    'capture',
    'ポーンで敵を取る。',
    'd3 から c4 への斜めの捕獲になる。',
  ],
  [
    '4k2r/8/8/4N3/8/8/8/K7 w - - 0 1',
    'Nf7',
    'exact',
    '白ナイトで h8 のルークを狙い、f7 に拠点を取る。',
    'f7 のナイトは h8 に利く。王手にはならない。',
  ],
  [
    '4k3/8/2n5/8/8/8/8/K4B2 w - - 0 1',
    'Bb5',
    'exact',
    'c6 のナイトを王に対してピンする。',
    'b5–e8 の線がナイトを縛る。',
  ],
  [
    'k7/8/1K6/8/8/8/8/4R3 w - - 0 1',
    'Re8#',
    'mate',
    '自王の利きを使い一手で詰める。',
    '白王が a7 と b7 を押さえる。',
  ],
  [
    '8/8/8/8/8/5k2/r7/7K b - - 0 1',
    'Ra1+',
    'backRankCheck',
    'ルークで最終段から王手をかける。',
    '最終段の利きと h2 の逃げ道は別々に調べる。',
  ],
  [
    '8/5P1k/4K3/8/8/8/8/8 w - - 0 1',
    'f8=Q',
    'exact',
    '遠いポーンをクイーンへ昇格させる。',
    'f8 に黒駒は届かずクイーンを得られる。',
  ],
  [
    '8/8/8/8/8/4k3/5p1K/8 b - - 0 1',
    'f1=Q',
    'exact',
    '黒ポーンをクイーンへ昇格させる。',
    '黒の昇格段は1段目。',
  ],
  [
    'd4 Nf6 c4 e6',
    'Nc3',
    'exact',
    'b1 のナイトを c3 へ出して d5 に利かせる。',
    'c4 のポーンと c3 のナイトが d5 を狙う。',
  ],
  [
    'e4 e5 Nf3 d6',
    'd4',
    'exact',
    'd ポーンを2歩進めて e5 に挑む。',
    '黒の中央ポーンに接触し、c1 の斜線も開く。',
  ],
  [
    '5rk1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1',
    'Re1',
    'to',
    '白ルークを e1 に置き、開いた筋を使う。',
    'e 筋には白黒ともにポーンがいない。',
  ],
  [
    '6k1/5ppp/8/8/8/7N/5PPP/6K1 w - - 0 1',
    'Nf4',
    'to',
    'h3 のナイトを f4 へ運ぶ。',
    '端から離れることで e6 や d5 を狙える。',
  ],
  [
    'e4 d5 exd5 Qxd5 d4',
    'Nc6',
    'exact',
    '黒の b8 ナイトで白の d4 を攻撃する。',
    '展開と脅威を一手で両立する。',
  ],
  [
    'e4 e5 Bc4 Bc5',
    'Nf3',
    'exact',
    '展開しながら e5 に当てる。',
    '黒には e5 を守る応手がある。攻撃した瞬間には得にならない。',
  ],
  [
    '6k1/5ppp/8/8/8/8/6PP/3R3K w - - 0 1',
    'Rd8#',
    'mate',
    '最後に全退路を確認して詰める。',
    '黒王の前のポーンが退路を塞ぎ、合い駒はない。',
  ],
  [
    'k7/ppp5/8/8/8/8/5P1P/6RK w - - 0 1',
    'Rg8#',
    'mate',
    '反対翼にいる黒王を最終段で詰める。',
    'b7 と a7 は味方駒で塞がる。',
  ],
]
export const exams = rows.map(([setup, san, rule, prompt, why], i) => {
  const g = setup.includes('/') ? new Chess(setup) : new Chess()
  if (!setup.includes('/')) for (const m of setup.split(' ')) g.move(m)
  return {
    key: 'exam-' + i,
    fen: g.fen(),
    san,
    rule: rule as Criterion,
    prompt,
    why,
  }
})
