import { useEffect, useMemo, useState } from 'react'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Board } from './Board'
import { db } from './db'
import { outcome, canPossiblyMateOnTime, startingPosition } from './domain'
import { search } from './engine'
type Match = {
  id: string
  fen: string
  moves: string[]
  side: 'w' | 'b'
  level: number
  result: string
  clock: number[]
  since: number
  timed: boolean
}
function current(g: Match) {
  const game = new Chess(g.fen)
  for (const san of g.moves) game.move(san)
  return game
}
function flagWinner(g: Chess) {
  const opponent = g.turn() === 'w' ? 'b' : 'w'
  if (!canPossiblyMateOnTime(g, opponent)) return ''
  return opponent === 'w' ? '白' : '黒'
}
function remaining(m: Match, t: number) {
  const clock = [...m.clock]
  if (m.timed && !m.result) {
    const idx = (m.fen.split(' ')[1] === 'w' ? 0 : 1) ^ m.moves.length % 2
    clock[idx] = Math.max(0, clock[idx] - (t - m.since))
  }
  return clock
}
function clockText(ms: number) {
  const sec = Math.ceil(ms / 1000)
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
}
function loadMatch() {
  try {
    const raw = localStorage.getItem('academy-match')
    if (raw) {
      const m = JSON.parse(raw) as Match
      current(m)
      return m
    }
  } catch {
    /* Old or damaged in-progress snapshot. Saved games live separately. */
  }
  return null
}
export function Play() {
  const [match, setMatch] = useState<Match | null>(loadMatch),
    [side, setSide] = useState('w'),
    [level, setLevel] = useState(3),
    [minutes, setMinutes] = useState(0),
    [fen, setFen] = useState(
      () => new URLSearchParams(location.search).get('fen') ?? '',
    ),
    [msg, setMsg] = useState(''),
    [retry, setRetry] = useState(0),
    [now, setNow] = useState(Date.now),
    [flip, setFlip] = useState(() => match?.side === 'b')
  const [legal, setLegal] = useState(
    () => localStorage.getItem('academy-legal') !== 'off',
  )
  const games =
    useLiveQuery(
      () => db.games.orderBy('date').reverse().limit(4).toArray(),
      [],
    ) ?? []
  const game = useMemo(() => (match ? current(match) : new Chess()), [match]),
    turn = game.turn()
  const last = useMemo(
    () =>
      game
        .history({ verbose: true })
        .slice(-1)
        .flatMap((m) => [m.from, m.to]),
    [game],
  )
  useEffect(() => {
    if (!match) return
    localStorage.setItem('academy-match', JSON.stringify(match))
    if (match.result) {
      const g = current(match)
      g.setHeader('White', match.side === 'w' ? 'Learner' : 'Stockfish')
      g.setHeader('Black', match.side === 'b' ? 'Learner' : 'Stockfish')
      g.setHeader(
        'Result',
        match.result.startsWith('白の勝ち')
          ? '1-0'
          : match.result.startsWith('黒の勝ち')
            ? '0-1'
            : '1/2-1/2',
      )
      void db
        .transaction('rw', db.games, async () => {
          if (await db.games.get(match.id)) return
          await db.games.add({
            id: match.id,
            pgn: g.pgn(),
            fen: g.fen(),
            side: match.side,
            level: match.level,
            result: match.result,
            date: match.since,
          })
        })
        .catch(() => setMsg('棋譜を保存できませんでした。'))
    }
  }, [match])
  useEffect(() => {
    if (!match || match.result || !match.timed) return
    const tick = () => {
      const t = Date.now()
      setNow(t)
      if (remaining(match, t).some((n) => n === 0))
        finish('時間切れ', flagWinner(current(match)))
    }
    const id = setInterval(tick, 200)
    return () => clearInterval(id)
    // Clock follows the current position.
  }, [match, turn])
  function finish(reason: string, winner: string) {
    setMatch((m) =>
      m && !m.result
        ? {
            ...m,
            clock: remaining(m, Date.now()),
            since: Date.now(),
            result: winner
              ? winner + 'の勝ち（' + reason + '）'
              : '引き分け（' + reason + '）',
          }
        : m,
    )
  }
  function play(move: string) {
    setMatch((m) => {
      if (!m || m.result) return m
      const g = current(m),
        t = Date.now(),
        clock = remaining(m, t)
      if (m.timed && clock.some((n) => n === 0))
        return {
          ...m,
          clock,
          since: t,
          result: flagWinner(g)
            ? flagWinner(g) + 'の勝ち（時間切れ）'
            : '引き分け（時間切れ・相手にメイト手段なし）',
        }
      const result = g.move(move)
      return {
        ...m,
        moves: [...m.moves, result.san],
        clock,
        since: t,
        result: outcome(g),
      }
    })
  }
  useEffect(() => {
    if (!match || match.result || match.side === turn) return
    const abort = new AbortController()
    search(
      current(match),
      match.level >= 16 ? 12 : match.level >= 8 ? 9 : 5,
      match.level,
      abort.signal,
    )
      .then(([r]) => {
        if (!abort.signal.aborted) play(r.playedMove ?? r.move)
      })
      .catch((e) => {
        if (!abort.signal.aborted) setMsg(e.message)
      })
    return () => abort.abort()
  }, [match, turn, retry])
  function start() {
    try {
      const g = startingPosition(fen.trim() || DEFAULT_POSITION)
      if (
        match &&
        !match.result &&
        !window.confirm('現在の対局を終了して新しい対局を始めますか？')
      )
        return
      const color =
        side === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : (side as 'w' | 'b')
      setMsg('')
      setNow(Date.now())
      setFlip(color === 'b')
      setMatch({
        id: crypto.randomUUID(),
        fen: g.fen(),
        moves: [],
        side: color,
        level,
        result: outcome(g),
        clock: [minutes * 60000, minutes * 60000],
        since: Date.now(),
        timed: minutes > 0,
      })
    } catch {
      setMsg('FEN を確認してください。')
    }
  }
  const clock = match ? remaining(match, Math.max(now, match.since)) : [0, 0]
  return (
    <>
      <header className="pageHead">
        <div>
          <p className="eyebrow">PLAY</p>
          <h1>CPU対局</h1>
          <p>手番と強さを選び「対局を始める」を押します。白ならあなたが先手です。</p>
        </div>
      </header>
      <div className="workbench">
        <section className="boardPanel">
          <Board
            game={game}
            flipped={flip}
            showLegal={legal}
            onMove={
              match && !match.result && match.side === turn ? play : undefined
            }
            last={last}
          />
          <div className="toolbar">
            <button onClick={() => setFlip(!flip)}>盤を反転</button>
            <button
              aria-pressed={legal}
              onClick={() => {
                setLegal(!legal)
                localStorage.setItem('academy-legal', legal ? 'off' : 'on')
              }}
            >
              合法手表示 {legal ? 'オン' : 'オフ'}
            </button>
            <span>
              {match?.timed
                ? '白 ' + clockText(clock[0]) + '　黒 ' + clockText(clock[1])
                : '時間無制限'}
            </span>
          </div>
        </section>
        <div className="panel">
          <h2>
            {match?.result ||
              (match
                ? match.side === turn
                  ? 'あなたの手番'
                  : 'CPU が思考中…'
                : '対局設定')}
          </h2>
          {match?.result && (
            <Link className="primary" to={'/analysis/' + match.id}>
              この棋譜を分析する
            </Link>
          )}
          {match && !match.result && (
            <div className="toolbar">
              <button
                onClick={() => {
                  if (confirm('この対局を投了しますか？'))
                    finish('投了', match.side === 'w' ? '黒' : '白')
                }}
              >
                投了する
              </button>
              {match.side === turn &&
                (game.isThreefoldRepetition() || game.isDrawByFiftyMoves()) && (
                  <button onClick={() => finish('申告', '')}>
                    引き分けを申告
                  </button>
                )}
            </div>
          )}
          <fieldset>
            <legend>新しい対局</legend>
            <label>
              手番
              <select value={side} onChange={(e) => setSide(e.target.value)}>
                <option value="w">白</option>
                <option value="b">黒</option>
                <option value="random">ランダム</option>
              </select>
            </label>
            <label>
              CPU の強さ
              <select value={level} onChange={(e) => setLevel(+e.target.value)}>
                {[
                  [0, '入門'],
                  [3, '初級'],
                  [10, '中級'],
                  [20, '上級'],
                ].map(([v, s]) => (
                  <option key={v} value={v}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              持ち時間
              <select
                value={minutes}
                onChange={(e) => setMinutes(+e.target.value)}
              >
                {[0, 3, 5, 10, 30].map((m) => (
                  <option key={m} value={m}>
                    {m ? m + ' 分' : '無制限'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              開始局面（任意の FEN）
              <input
                value={fen}
                onChange={(e) => setFen(e.target.value)}
                placeholder="標準初期局面"
              />
            </label>
            <button className="primary" onClick={start}>
              対局を始める
            </button>
          </fieldset>
          {msg && (
            <p role="alert">
              {msg}{' '}
              <button
                onClick={() => {
                  setMsg('')
                  setRetry(retry + 1)
                }}
              >
                再試行
              </button>
            </p>
          )}
          <h3>棋譜</h3>
          <p>{match?.moves.join('　') || 'まだ着手はありません。'}</p>
        </div>
      </div>
      <div className="sectionHead">
        <h2>保存した対局</h2>
      </div>
      {games.length ? (
        games.map((g) => (
          <Link className="rowLink" key={g.id} to={'/analysis/' + g.id}>
            {g.result}
            <span>{new Date(g.date).toLocaleDateString('ja-JP')} →</span>
          </Link>
        ))
      ) : (
        <p>対局を終えると、ここから棋譜を開けます。</p>
      )}
    </>
  )
}
