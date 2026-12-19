import { useId, useState } from 'react'
import { Chess, type PieceSymbol, type Square } from 'chess.js'
export const symbols = {
  w: { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕', k: '♔' },
  b: { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' },
}
export const names = {
  p: 'ポーン',
  n: 'ナイト',
  b: 'ビショップ',
  r: 'ルーク',
  q: 'クイーン',
  k: 'キング',
}
type Props = {
  game: Chess
  flipped?: boolean
  onMove?: (san: string) => void
  last?: string[]
  showLegal?: boolean
  arrow?: [Square, Square]
  highlight?: string[]
}
export function Board(props: Props) {
  return <Squares key={props.game.fen() + String(props.flipped)} {...props} />
}
function Squares({
  game,
  flipped = false,
  onMove,
  last = [],
  showLegal = true,
  highlight = [],
  arrow,
}: Props) {
  const [focus, setFocus] = useState<Square>(flipped ? 'h1' : 'a8')
  const [from, setFrom] = useState<Square | null>(null),
    [promotion, setPromotion] = useState<Square | null>(null)
  const files = [...'abcdefgh'],
    ranks = [8, 7, 6, 5, 4, 3, 2, 1]
  if (flipped) {
    files.reverse()
    ranks.reverse()
  }
  const arrowId = useId()
  const point = (sq: Square) => [
    files.indexOf(sq[0]) + 0.5,
    ranks.indexOf(Number(sq[1])) + 0.5,
  ]
  const path = arrow?.map(point)
  const moves = from ? game.moves({ square: from, verbose: true }) : []
  function select(to: Square, source: Square | null = from) {
    if (!onMove) return
    const options = source
      ? game.moves({ square: source, verbose: true }).filter((m) => m.to === to)
      : []
    if (options.length > 1) {
      setFrom(source)
      setPromotion(to)
      return
    }
    if (options[0]) {
      setFrom(null)
      onMove(options[0].san)
      return
    }
    setFrom(game.get(to)?.color === game.turn() && source !== to ? to : null)
  }
  return (
    <div className="boardFrame">
      <div className="board" aria-label="チェス盤">
        {ranks.flatMap((rank, y) =>
          files.map((file, x) => {
            const sq = (file + rank) as Square,
              p = game.get(sq)
            return (
              <button
                type="button"
                key={sq}
                data-square={sq}
                tabIndex={focus === sq ? 0 : -1}
                onFocus={() => setFocus(sq)}
                onKeyDown={(e) => {
                  const offsets: Record<string, [number, number]> = {
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                  }
                  const offset = offsets[e.key]
                  if (!offset) return
                  e.preventDefault()
                  const tx = x + offset[0],
                    ty = y + offset[1]
                  if (files[tx] && ranks[ty])
                    e.currentTarget.parentElement
                      ?.querySelector<HTMLButtonElement>(
                        '[data-square="' + files[tx] + ranks[ty] + '"]',
                      )
                      ?.focus()
                }}
                aria-label={
                  sq +
                  (p
                    ? ' ' + (p.color === 'w' ? '白' : '黒') + names[p.type]
                    : ' 空き')
                }
                aria-pressed={from === sq}
                className={
                  'square ' +
                  ((x + y) % 2 ? 'dark' : 'light') +
                  (from === sq ? ' selected' : '') +
                  (last.includes(sq) || highlight.includes(sq)
                    ? ' marked'
                    : '') +
                  (p?.type === 'k' && p.color === game.turn() && game.isCheck()
                    ? ' checked'
                    : '')
                }
                draggable={!!onMove && p?.color === game.turn()}
                onDragStart={(e) => {
                  setFrom(sq)
                  e.dataTransfer.setData('text/plain', sq)
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const start = e.dataTransfer.getData('text/plain')
                  if (/^[a-h][1-8]$/.test(start)) select(sq, start as Square)
                }}
                onClick={() => select(sq)}
              >
                {x === 0 && <small className="rank">{rank}</small>}
                {y === 7 && <small className="file">{file}</small>}
                {p && (
                  <span className={'piece ' + p.color}>
                    {symbols.b[p.type]}
                  </span>
                )}
                {showLegal && moves.some((m) => m.to === sq) && (
                  <i className={'legal ' + (p ? 'capture' : '')} />
                )}
              </button>
            )
          }),
        )}
        {path && (
          <svg className="boardArrow" viewBox="0 0 8 8" aria-hidden="true">
            <defs>
              <marker
                id={arrowId}
                markerWidth="3"
                markerHeight="3"
                refX="2.5"
                refY="1.5"
                orient="auto"
              >
                <path d="M0 0 L3 1.5 L0 3 Z" fill="currentColor" />
              </marker>
            </defs>
            <line
              x1={path[0][0]}
              y1={path[0][1]}
              x2={path[1][0]}
              y2={path[1][1]}
              stroke="currentColor"
              strokeWidth=".13"
              markerEnd={'url(#' + arrowId + ')'}
            />
          </svg>
        )}
      </div>
      {promotion && (
        <div className="promotion" role="dialog" aria-label="昇格先">
          <strong>昇格する駒</strong>
          {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                const move = moves.find(
                  (m) => m.to === promotion && m.promotion === t,
                )
                if (move) onMove?.(move.san)
                setFrom(null)
                setPromotion(null)
              }}
            >
              {names[t]}
            </button>
          ))}
          <button onClick={() => setPromotion(null)}>戻る</button>
        </div>
      )}
    </div>
  )
}
