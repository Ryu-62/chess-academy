import { useState } from 'react'
import { Board } from './Board'
import { position } from './domain'

export const mateFen = '7k/8/p4K2/8/8/8/4Q3/8 w - - 0 1'
export const kingApproach = 'Kf7'
export function MateStudy() {
  const [reply, setReply] = useState('Kh7'),
    [moves, setMoves] = useState<string[]>([]),
    [feedback, setFeedback] = useState('')
  const game = position(mateFen, moves)
  const replies = position(mateFen, [kingApproach]).moves()
  function move(san: string) {
    if (!moves.length) {
      if (san !== kingApproach) {
        setFeedback(
          'この実習では、まず白王を f7 に運んで g 筋の退路を押さえます。',
        )
        return
      }
      setMoves([san, reply])
      setFeedback('黒は ' + reply + '。次の一手で詰めてください。')
      return
    }
    const g = position(mateFen, [...moves, san])
    if (!g.isCheckmate()) {
      setFeedback('黒には応手が残っています。h 筋の逃げ道を調べましょう。')
      return
    }
    setMoves([...moves, san])
    setFeedback(
      '詰みです。白王が g6・g7・g8 の退路を押さえ、クイーンが h 筋を封鎖しました。もう一方の応手でも確かめましょう。',
    )
  }
  return (
    <details className="study panel">
      <summary>発展問題　白の2手で必ず詰むことを確かめる</summary>
      <p>
        白王を f7
        に進める手から始めます。黒が王を逃がした場合と、ポーンを動かした場合を両方読みましょう。
      </p>
      <div className="workbench">
        <Board game={game} onMove={game.isCheckmate() ? undefined : move} />
        <div>
          <label>
            調べる黒の応手
            <select
              value={reply}
              onChange={(e) => {
                setReply(e.target.value)
                setMoves([])
                setFeedback('')
              }}
            >
              {replies.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              setMoves([])
              setFeedback('')
            }}
          >
            解き直す
          </button>
          <p role="status">{feedback}</p>
        </div>
      </div>
    </details>
  )
}
