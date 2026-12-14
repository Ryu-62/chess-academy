import { Chess } from 'chess.js'
export type Evaluation = {
  playedMove?: string
  move: string
  score: number
  mate: boolean
  depth: number
  pv: string[]
}
export async function search(
  game: Chess,
  depth: number,
  skill: number,
  signal: AbortSignal,
  lines = 1,
): Promise<Evaluation[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/engine/stockfish-19-lite-single.js')
    const results = new Map<number, Evaluation>()
    const timer = setTimeout(
      () => finish(new Error('探索がタイムアウトしました。')),
      30000,
    )
    function finish(error?: Error) {
      clearTimeout(timer)
      worker.terminate()
      signal.removeEventListener('abort', cancel)
      if (error) reject(error)
      else
        resolve(
          [...results.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]),
        )
    }
    function cancel() {
      finish(new DOMException('探索をキャンセルしました', 'AbortError'))
    }
    if (signal.aborted) {
      cancel()
      return
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onerror = () =>
      finish(new Error('Stockfish を読み込めませんでした。'))
    worker.onmessage = ({ data }) => {
      const line = String(data)
      if (line === 'uciok') {
        worker.postMessage('setoption name Skill Level value ' + skill)
        worker.postMessage('setoption name MultiPV value ' + lines)
        worker.postMessage('isready')
      }
      if (line === 'readyok') {
        const history = game.history({ verbose: true })
        worker.postMessage(
          'position fen ' +
            (history[0]?.before ?? game.fen()) +
            (history.length
              ? ' moves ' + history.map((m) => m.lan).join(' ')
              : ''),
        )
        worker.postMessage('go depth ' + depth)
      }
      const s = line.match(/ score (cp|mate) (-?\d+)/),
        pv = line.match(/ pv (.+)$/)
      if (s && pv) {
        const uci = pv[1].trim().split(/\s+/)
        results.set(Number(line.match(/ multipv (\d+)/)?.[1] ?? 1), {
          move: uci[0],
          depth: Number(line.match(/ depth (\d+)/)?.[1] ?? 0),
          score: Number(s[2]) * (game.turn() === 'w' ? 1 : -1),
          mate: s[1] === 'mate',
          pv: uci,
        })
      }
      if (line.startsWith('bestmove ')) {
        const move = line.split(' ')[1]
        if (
          !results.size ||
          !game.moves({ verbose: true }).some((m) => m.lan === move)
        )
          finish(new Error('有効な探索結果を取得できませんでした。'))
        else {
          if (lines === 1) results.get(1)!.playedMove = move
          finish()
        }
      }
    }
    worker.postMessage('uci')
  })
}
export function evalText(e: Evaluation) {
  if (e.mate)
    return (
      (e.score > 0 ? '白' : '黒') + 'が ' + Math.abs(e.score) + ' 手でメイト'
    )
  return (e.score > 0 ? '+' : '') + (e.score / 100).toFixed(2)
}
