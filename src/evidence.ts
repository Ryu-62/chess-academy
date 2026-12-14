import { Chess } from 'chess.js'
import { outcome } from './domain'

export function inspectGame(pgn: string) {
  const g = new Chess()
  try {
    g.loadPgn(pgn, { strict: true })
  } catch {
    throw Error('PGNのヘッダーと着手を確認してください。')
  }
  const history = g.history({ verbose: true })
  const result = g.getHeaders().Result
  if (!history.length || !['1-0', '0-1', '1/2-1/2'].includes(result ?? ''))
    throw Error('終了結果のある棋譜を選んでください。')
  const terminal = outcome(g)
  const expected = g.isCheckmate()
    ? g.turn() === 'w'
      ? '0-1'
      : '1-0'
    : '1/2-1/2'
  if (terminal && result !== expected)
    throw Error('PGNの結果が盤上の終局と一致しません。')
  return {
    history,
    headers: g.getHeaders(),
    signature:
      history[0].before.split(' ').slice(0, 4).join(' ') +
      ' ' +
      history.map((m) => m.lan).join(' '),
  }
}
export function decision(
  pgn: string,
  ply: number,
  candidate: string,
  reply: string,
  blackOnly: boolean,
) {
  const { history } = inspectGame(pgn)
  const at = history[ply - 1]
  if (!at || (blackOnly && at.color !== 'b'))
    throw Error('自分が指した重要局面を手数（半手）で指定してください。')
  const g = new Chess(at.before)
  try {
    g.move(candidate, { strict: true })
  } catch {
    throw Error('候補手はその局面から指せるSANで入力してください。')
  }
  if (outcome(g)) {
    if (reply.trim()) throw Error('終局後の応手は空欄にしてください。')
  } else {
    try {
      g.move(reply, { strict: true })
    } catch {
      throw Error('相手の応手を候補手の直後から指せるSANで入力してください。')
    }
  }
  return at.before
}
