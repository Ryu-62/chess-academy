import { useState, useRef, useEffect } from 'react'
import { Chess } from 'chess.js'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Lightbulb } from 'lucide-react'
import { decision, inspectGame } from './evidence'
import { search, evalText } from './engine'
import { Board } from './Board'
import { workshops } from './content/workshops'
import { changeProgress, db, recordAnswer } from './db'
import { position, type Progress } from './domain'
import type { Lesson } from './content/lessons'
export function Workshop({
  l,
  p,
  advance,
}: {
  l: Lesson
  p: Progress
  advance: () => void
}) {
  const w = workshops[l.id - 1],
    moves = p.labMoves ?? [],
    game = position(w.fen, moves)
  const [hint, setHint] = useState(false),
    [msg, setMsg] = useState(''),
    [flip, setFlip] = useState(false)
  const valid = w.paths.filter((line) => moves.every((m, i) => line[i] === m)),
    next = valid[0]?.[moves.length]
  async function play(san: string) {
    const path = valid.find((line) => line[moves.length] === san),
      ok = !!path,
      seq = path ? path.slice(0, moves.length + 2) : moves
    await recordAnswer(
      l.id,
      'workshop',
      san,
      ok,
      hint,
      (x) => {
        if (path) {
          x.labMoves = seq
          x.labSolved = seq.length === path.length
        }
      },
      (!ok || hint) && next
        ? {
            key: 'lab-' + l.id + '-' + moves.length,
            lesson: l.id,
            edition: 2,
            lines: valid.map((path) => path.slice(moves.length)),
            fen: game.fen(),
            san: next,
            accepted: valid.map((path) => path[moves.length]),
            note: w.prompt,
            due: Date.now(),
            count: 0,
          }
        : undefined,
    )
    setHint(false)
    setMsg(
      !ok
        ? san +
            ' はこの課題の手順と異なります。指定の目標と移動先を読み直してください。'
        : path && seq.length < path.length
          ? '相手の応手を盤に反映しました。続きの一手を指してください。'
          : w.model,
    )
  }
  return (
    <div className="workbench">
      <section className="boardPanel">
        <Board
          game={game}
          flipped={flip}
          onMove={p.labSolved ? undefined : play}
          last={game
            .history({ verbose: true })
            .slice(-1)
            .flatMap((m) => [m.from, m.to])}
        />
        <div className="toolbar">
          <button onClick={() => setFlip(!flip)}>盤を反転</button>
          <span>{moves.join(' ') || '開始局面'}</span>
        </div>
      </section>
      <section className="panel">
        <p className="eyebrow">応用実習</p>
        <h2>{w.title}</h2>
        <p>{w.prompt}</p>{!p.labSolved && <p className="cue">{game.turn()==="w"?"白":"黒"}の番です。盤上で一手指しましょう。相手の応手は自動で進みます。</p>}
        {!p.labSolved && next && (
          <button onClick={() => setHint(true)}>
            <Lightbulb /> ヒントを見る
          </button>
        )}
        {hint && next && (
          <p>
            次に注目する駒は{' '}
            {position(game.fen(), [next]).history({ verbose: true })[0].from}{' '}
            にあります。
          </p>
        )}
        {msg && (
          <p className="feedback" role="status">
            {msg}
          </p>
        )}
        {p.labSolved && (
          <>
            {!msg && <p>{w.model}</p>}
            <h3>振り返り</h3>
            <p>{w.reflect}</p>
            <Reflection l={l} p={p} />
            <button
              className="primary"
              disabled={
                requiresEvidence(l.id) &&
                (!p.reflection?.trim() ||
                  !p.evidence ||
                  (!p.complete && !p.decision))
              }
              onClick={advance}
            >
              理解度確認に進む <ArrowRight />
            </button>
          </>
        )}
      </section>
    </div>
  )
}
const requiresEvidence = (id: number) => [45, 46, 48].includes(id)
function Reflection({ l, p }: { l: Lesson; p: Progress }) {
  const allGames =
    useLiveQuery(() => db.games.orderBy('date').reverse().toArray(), []) ?? []
  const records =
    l.id === 46 ? allGames.filter((g) => g.side === 'b') : allGames
  const [note, setNote] = useState(p.reflection ?? ''),
    [msg, setMsg] = useState('')
  const [pgn, setPgn] = useState(p.evidence ?? '')
  const required = requiresEvidence(l.id)
  const [ply, setPly] = useState(p.decision?.ply ?? 1),
    [candidate, setCandidate] = useState(p.decision?.candidate ?? ''),
    [reply, setReply] = useState(p.decision?.reply ?? ''),
    [blackName, setBlackName] = useState(p.decision?.blackName ?? '')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [pgn, ply, candidate, reply])
  async function compare() {
    pending.current?.abort()
    const ctrl = new AbortController()
    pending.current = ctrl
    try {
      const fen = decision(pgn, ply, candidate, reply, l.id === 46)
      setMsg('候補を探索中…')
      const options = await search(new Chess(fen), 9, 20, ctrl.signal, 3)
      if (!ctrl.signal.aborted)
        setMsg(
          '深さ9・白視点。自分の候補 ' +
            candidate +
            ' ／ Stockfish候補 ' +
            options
              .map(
                (e) =>
                  new Chess(fen).move(e.move).san + ' (' + evalText(e) + ')',
              )
              .join('、') +
            '。応手の違いを考えましょう。',
        )
    } catch (e) {
      if (!ctrl.signal.aborted) setMsg((e as Error).message)
    }
  }
  async function save() {
    try {
      if (required) {
        const { signature, headers } = inspectGame(pgn)
        const known = allGames.find((g) => g.pgn === pgn)
        if (
          l.id === 46 &&
          (known
            ? known.side !== 'b'
            : !blackName.trim() ||
              blackName.trim() === '?' ||
              headers.Black !== blackName.trim())
        )
          throw Error(
            '黒番で指した保存対局を選ぶか、PGNのBlack欄と一致する自分の名前を入力してください。',
          )
        decision(pgn, ply, candidate, reply, l.id === 46)
        if (!note.trim()) throw Error('候補を選んだ理由を記録してください。')
        await db.transaction('rw', db.progress, async () => {
          for (const x of await db.progress.toArray()) {
            if (x.id === l.id || !x.evidence) continue
            let previous
            try {
              previous = inspectGame(x.evidence).signature
            } catch {
              continue
            }
            if (signature === previous)
              throw Error(
                '別の実戦試験で提出した棋譜です。別の対局を選んでください。',
              )
          }
          await changeProgress(l.id, (x) => {
            x.reflection = note.trim()
            x.evidence = pgn
            x.decision = { ply, candidate, reply, blackName }
          })
        })
      } else
        await changeProgress(l.id, (x) => {
          x.reflection = note.trim()
        })
      setMsg('振り返りを保存しました。')
    } catch (e) {
      setMsg((e as Error).message)
    }
  }
  return (
    <details open={required}>
      <summary>
        学習ノート{required ? '（実戦試験・必須）' : '（任意）'}
      </summary>
      <p>
        {required
          ? 'CPU対局を終えて棋譜を選ぶか、終了結果付きの実戦PGNを入力してください。迷った手、別の候補、その理由を記録します。'
          : '見つけたマス・候補手・相手の応手を自分の言葉で残しましょう。'}
      </p>
      {required && (
        <>
          <label>
            保存対局
            <select
              value={records.find((g) => g.pgn === pgn)?.id ?? ''}
              onChange={(e) =>
                setPgn(records.find((g) => g.id === e.target.value)?.pgn ?? '')
              }
            >
              <option value="">棋譜を選ぶ</option>
              {records.map((g) => (
                <option value={g.id} key={g.id}>
                  {new Date(g.date).toLocaleString('ja-JP')} {g.result}
                </option>
              ))}
            </select>
          </label>
          {l.id === 46 && <p>第46講は自分が黒で指した棋譜を使います。</p>}
          <label>
            実戦PGN
            <textarea value={pgn} onChange={(e) => setPgn(e.target.value)} />
          </label>
          {l.id === 46 && (
            <label>
              外部PGNの自分の黒番名
              <input
                value={blackName}
                onChange={(e) => setBlackName(e.target.value)}
              />
            </label>
          )}
          <label>
            重要局面（開始から数えた半手、初手は1）
            <input
              type="number"
              min="1"
              value={ply}
              onChange={(e) => setPly(Number(e.target.value))}
            />
          </label>
          <label>
            その局面での候補手（SAN）
            <input
              value={candidate}
              onChange={(e) => setCandidate(e.target.value)}
            />
          </label>
          <label>
            想定した応手（SAN、終局なら空欄）
            <input value={reply} onChange={(e) => setReply(e.target.value)} />
          </label>
          <button onClick={() => void compare()}>
            この局面でエンジンの候補と比較
          </button>
          <p>
            記述例「1.e4 に対し黒の候補を e5 と c5 で比較した。e5 なら 2.Nf3 が
            e5 を攻撃するので Nc6 の守りまで考えた」。理由の質は自己評価します。
          </p>
          <a href="/play" target={location.protocol==="academy:"?"_self":"_blank"} rel="noreferrer">
            CPU対局を開始 →
          </a>
        </>
      )}
      <p>
        自己評価では、①候補を二つ比べたか、②相手の応手を具体的に示したか、③盤面の根拠から結論を説明したかを確認します。
      </p>
      <label>
        判断理由
        <textarea
          placeholder="例　相手の王手を防ぐために、この手を選びました。" maxLength={12000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <button onClick={() => void save()}>ノートを保存</button>
      {msg && <p role="status">{msg}</p>}
    </details>
  )
}
