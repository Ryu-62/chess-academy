import { Chess } from 'chess.js'
import type { Lesson } from './content/lessons'
export type Question = '局面の読み方' | 'ルールの確認' | '練習の進め方'
export const questions: Question[] = [
  '局面の読み方',
  'ルールの確認',
  '練習の進め方',
]
export function studyHelp(question: Question, fen: string, l: Lesson) {
  const g = new Chess(fen),
    side = g.turn() === 'w' ? '白' : '黒'
  if (question === '練習の進め方') return l.practice
  if (question === 'ルールの確認') return l.body
  if (g.isCheckmate())
    return side + '番に合法手がなく、王手されています。チェックメイトです。'
  if (g.isStalemate())
    return side + '番に合法手がなく、王手されていません。ステイルメイトです。'
  return (
    side +
    '番です。' +
    (g.isCheck()
      ? '王手を受けています。王の移動・捕獲・合い駒を調べましょう。'
      : 'まず双方の王を探し、相手が次にできる王手と捕獲を調べましょう。') +
    'この局面の合法手は ' +
    g.moves().length +
    ' 手です。'
  )
}
