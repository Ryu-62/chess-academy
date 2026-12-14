import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useParams } from 'react-router-dom'
import { Board } from './Board'
import { db } from './db'
import { outcome, type RecordGame } from './domain'
import { evalText, search, type Evaluation } from './engine'
function timeline(pgn: string) {
  const g = new Chess()
  if (pgn) g.loadPgn(pgn)
  const hist = g.history({ verbose: true })
  return {
    fens: [hist[0]?.before ?? g.fen(), ...hist.map((m) => m.after)],
    moves: hist.map((m) => m.san),
  }
}
function variation(fen: string, line: string[]) {
  const g = new Chess(fen)
  return line
    .slice(0, 6)
    .map((m) => g.move(m).san)
    .join(' ')
}
const value = (v: Evaluation) =>
  v.mate ? Math.sign(v.score) * (10000 - Math.abs(v.score)) : v.score
export function Analysis() {
  const id = useParams().id
  const saved =
    useLiveQuery(() => db.games.orderBy('date').reverse().toArray(), []) ?? []
  const [text, setText] = useState(''),
    [pgn, setPgn] = useState(''),
    [ply, setPly] = useState(0),
    [evaluations, setEvals] = useState<Record<number, Evaluation[]>>({}),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(''),
    [flip, setFlip] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const [savedId, setSavedId] = useState('')
  const { fens, moves } = useMemo(() => timeline(pgn), [pgn]),
    fen = fens[ply],
    g = new Chess(fen),
    entry = evaluations[ply]?.[0]
  function load(s: string, record?: RecordGame) {
    try {
      const game = new Chess()
      game.loadPgn(s)
      abort.current?.abort()
      setBusy(false)
      setPgn(game.pgn())
      setText(game.pgn())
      setPly(0)
      setEvals(record?.analysis?.positions ?? {})
      setSavedId(record?.id ?? '')
      setMsg('')
    } catch {
      setMsg('PGN の手順またはヘッダーを確認してください。')
    }
  }
  const selected = saved.find((s) => s.id === id)
  const selectedPgn = selected?.pgn
  useEffect(() => {
    if (selected) load(selected.pgn, selected)
  }, [id, selectedPgn])
  useEffect(() => () => abort.current?.abort(), [])
  async function run(all: boolean) {
    abort.current?.abort()
    const control = new AbortController()
    abort.current = control
    setBusy(true)
    setMsg('')
    try {
      const pos = new Chess(fens[0])
      if (!all) for (const move of moves.slice(0, ply)) pos.move(move)
      for (const i of all ? fens.map((_, i) => i) : [ply]) {
        if (all && i > 0) pos.move(moves[i - 1])
        if (!pos.moves().length) continue
        const ev = await search(pos, 9, 20, control.signal, all ? 1 : 3)
        if (control.signal.aborted) return
        setEvals((prev) => ({ ...prev, [i]: ev }))
        if (savedId) {
          await db.transaction('rw', db.games, async () => {
            const record = await db.games.get(savedId)
            if (record && record.pgn === pgn)
              await db.games.update(savedId, {
                analysis: {
                  engine: 'Stockfish 19 lite',
                  depth: 9,
                  positions: { ...record.analysis?.positions, [i]: ev },
                },
              })
          })
        }
      }
    } catch (e) {
      if (!control.signal.aborted) setMsg(String(e))
    } finally {
      if (abort.current === control) setBusy(false)
    }
  }
  async function saveReview() {
    if (!entry) return
    await db.review.put({
      key: 'game-' + fen,
      lesson: 0,
      fen,
      edition: 2,
      accepted: (evaluations[ply] ?? []).map(
        (e) => new Chess(fen).move(e.move).san,
      ),
      san: new Chess(fen).move(entry.move).san,
      note: '解析で示された候補手を再現しましょう。',
      due: Date.now(),
      count: 0,
    })
    setMsg('この局面を復習に保存しました。')
  }
  const evaluated = Object.entries(evaluations)
    .map(([i, a]) => ({ i: +i, n: value(a[0]) }))
    .sort((a, b) => a.i - b.i)
  const swings = evaluated
    .flatMap((x) => {
      const prev = evaluations[x.i - 1]?.[0]
      return prev ? [{ i: x.i, delta: x.n - value(prev) }] : []
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 3)
  return (
    <>
      <header className="pageHead">
        <div>
          <p className="eyebrow">ANALYSIS</p>
          <h1>棋譜分析</h1>
          <p>局面を選び、Stockfish の候補手と自分の読みを比較します。</p>
        </div>
      </header>
      <div className="workbench">
        <section className="boardPanel">
          <Board game={g} flipped={flip} />
          <div className="toolbar">
            <button onClick={() => setFlip(!flip)}>反転</button>
            <button disabled={!ply} onClick={() => setPly(ply - 1)}>
              ← 前
            </button>
            <span>
              {ply} / {fens.length - 1}
            </span>
            <button
              disabled={ply === fens.length - 1}
              onClick={() => setPly(ply + 1)}
            >
              次 →
            </button>
          </div>
          <p className="notation" aria-label="選択した指し手">
            {ply ? ply + ' 半手目　' + moves[ply - 1] : '開始局面'}
          </p>
          <input
            aria-label="解析局面"
            type="range"
            min="0"
            max={fens.length - 1}
            value={ply}
            onChange={(e) => setPly(+e.target.value)}
          />
          <details>
            <summary>この局面の FEN</summary>
            <label>
              FEN をコピー
              <input
                aria-label="現在の FEN"
                className="fen"
                readOnly
                value={fen}
                onFocus={(e) => e.target.select()}
              />
            </label>
          </details>
        </section>
        <section className="panel">
          <h2>局面の評価</h2>
          <p>
            白から見た評価値　
            <strong>
              {entry
                ? evalText(entry)
                : g.isCheckmate()
                  ? 'チェックメイト'
                  : outcome(g) || '未解析'}
            </strong>
          </p>
          <div className="toolbar">
            <button
              className="primary"
              disabled={busy || !g.moves().length}
              onClick={() => void run(false)}
            >
              この局面を解析
            </button>
            <button
              disabled={busy || fens.length < 2}
              onClick={() => void run(true)}
            >
              全手を解析
            </button>
            {busy && (
              <button onClick={() => abort.current?.abort()}>中止</button>
            )}
          </div>
          {busy && <p role="status">解析中…</p>}
          {evaluations[ply]?.map((e, i) => (
            <p className="variation" key={e.move}>
              {i + 1}. {variation(fen, e.pv)}　<b>{evalText(e)}</b>
            </p>
          ))}
          {entry && (
            <p>
              Stockfish 19 lite · 探索深度 {entry.depth}　
              {savedId ? '解析結果を棋譜と一緒に保存' : ''}
            </p>
          )}
          {entry && moves[ply] && (
            <div>
              <h3>実戦の一手を検討する</h3>
              <p>
                実戦は {moves[ply]}。探索の第1候補は{' '}
                {new Chess(fen).move(entry.move).san}
                。候補の読み筋では相手がどう応じるかを確認しましょう。
              </p>
              {(() => {
                const after = new Chess(fen)
                after.move(moves[ply])
                const replies = after.moves({ verbose: true }),
                  mate = replies.find((m) => m.san.endsWith('#')),
                  capture = replies.find((m) => m.captured)
                return (
                  <p>
                    {mate
                      ? '実戦手の後、相手には一手メイト ' +
                        mate.san +
                        ' があります。'
                      : capture
                        ? '実戦手の後、相手には ' +
                          capture.san +
                          ' という合法な駒取りがあります。取り返しまで読んで交換の収支を確かめます。'
                        : '相手からすぐ指せる駒取りはありません。駒の働きと王の安全を比較しましょう。'}{' '}
                    <Link to={'/lesson/' + (mate ? 13 : capture ? 7 : 37)}>
                      関連講義へ
                    </Link>
                  </p>
                )
              })()}
            </div>
          )}
          {entry && (
            <button onClick={() => void saveReview()}>復習に保存</button>
          )}
          {evaluated.length > 1 && (
            <>
              <h3>評価の推移（白視点）</h3>
              <div className="evalChart">
                {evaluated.map((x) => (
                  <button
                    key={x.i}
                    title={x.i + ' 半手目 ' + evalText(evaluations[x.i][0])}
                    onClick={() => setPly(x.i)}
                    style={{
                      height: Math.max(6, Math.min(95, 50 + x.n / 12)) + '%',
                    }}
                  />
                ))}
              </div>
              <h3>評価変化が大きい局面</h3>
              {swings.map((x) => (
                <button key={x.i} onClick={() => setPly(x.i - 1)}>
                  {x.i} 半手目 {moves[x.i - 1]} の直前
                </button>
              ))}
              <p>
                <Link to="/lesson/40">関連講義：局面評価と比較 →</Link>
              </p>
            </>
          )}
          {msg && <p role="status">{msg}</p>}
          <details open={!pgn}>
            <summary>PGN を読み込む・コピーする</summary>
            <textarea
              aria-label="PGN"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="toolbar">
              <button onClick={() => load(text)}>棋譜を読み込む</button>
              <button
                disabled={!pgn}
                onClick={() => {
                  const url = URL.createObjectURL(
                      new Blob([pgn], { type: 'application/x-chess-pgn' }),
                    ),
                    a = document.createElement('a')
                  a.href = url
                  a.download = 'chess-academy.pgn'
                  a.click()
                  setTimeout(() => URL.revokeObjectURL(url), 1000)
                }}
              >
                PGN を書き出す
              </button>
            </div>
          </details>
        </section>
      </div>
      <div className="sectionHead">
        <h2>対局履歴</h2>
      </div>
      {saved.length ? (
        saved.map((s) => (
          <Link key={s.id} className="rowLink" to={'/analysis/' + s.id}>
            {s.result}
            <span>棋譜を開く →</span>
          </Link>
        ))
      ) : (
        <p>CPU対局を終えると棋譜が保存されます。</p>
      )}
    </>
  )
}
