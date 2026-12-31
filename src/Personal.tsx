import { Offline } from './Offline'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Chess } from 'chess.js'
import { db, finishReview, exportData, importData } from './db'
import { Board } from './Board'
import { lessons, chapters } from './content/lessons'
import { chapterInsights } from './insights'
import { score } from './domain'
export function ReviewPage() {
  const items = useLiveQuery(() => db.review.orderBy('due').toArray(), []) ?? []
  const [played, setPlayed] = useState<string[]>([])
  const [written, setWritten] = useState(''),
    [showModel, setShowModel] = useState(false)
  const [key, setKey] = useState(''),
    [msg, setMsg] = useState(''),
    [solved, setSolved] = useState(false)
  const r = items.find((i) => i.key === key)
  return (
    <>
      <header className="pageHead">
        <div>
          <p className="eyebrow">REVIEW</p>
          <h1>復習</h1>
          <p>
            誤答・ヒントを使った演習と、棋譜から保存した局面を解き直します。
          </p>
        </div>
      </header>
      {r && (
        <div className="workbench">
          {r.written ? (
            <div className="panel">
              <label>
                自分の説明
                <textarea
                  value={written}
                  onChange={(e) => setWritten(e.target.value)}
                />
              </label>
              <button
                disabled={!written.trim()}
                onClick={() => setShowModel(true)}
              >
                模範解答と照合
              </button>
              {showModel && (
                <>
                  <p>{r.written.model}</p>
                  <p>{r.written.criteria}</p>
                  {[true, false].map((ok) => (
                    <button
                      key={String(ok)}
                      disabled={solved}
                      onClick={async () => {
                        await finishReview(r.key, written, ok)
                        setSolved(ok)
                        setMsg(
                          ok
                            ? '自己評価を保存しました。'
                            : 'もう一度説明を組み立てましょう。',
                        )
                      }}
                    >
                      {ok ? '根拠を説明できた' : '要復習'}
                    </button>
                  ))}
                </>
              )}
            </div>
          ) : r.choice ? (
            <div className="panel answers">
              {r.choice.choices.map((c) => (
                <button
                  disabled={solved}
                  key={c}
                  onClick={async () => {
                    const ok = c === r.choice!.answer
                    setSolved(ok)
                    setMsg(
                      ok
                        ? '正解。' + r.choice!.why
                        : 'もう一度、問題の条件を確認しましょう。',
                    )
                    await finishReview(r.key, c, ok)
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          ) : (
            <Board
              game={(() => {
                const g = new Chess(r.fen)
                for (const move of played) g.move(move)
                return g
              })()}
              onMove={
                solved
                  ? undefined
                  : async (san) => {
                      if (r.lines) {
                        const path = r.lines.find(
                          (line) =>
                            played.every((m, i) => m === line[i]) &&
                            line[played.length] === san,
                        )
                        if (path) {
                          const seq = path.slice(0, played.length + 2)
                          setPlayed(seq)
                          if (seq.length < path.length) {
                            setMsg(
                              '相手の応手を反映しました。続きの一手を考えましょう。',
                            )
                            return
                          }
                        }
                        setSolved(!!path)
                        setMsg(
                          path
                            ? '正解。手順を最後まで再現しました。'
                            : 'この応手は課題の条件を満たしません。',
                        )
                        await finishReview(r.key, san, !!path)
                        return
                      }
                      const ok = san === r.san || !!r.accepted?.includes(san)
                      setSolved(ok)
                      if (ok) setPlayed([san])
                      setMsg(
                        ok
                          ? '正解。次回の復習日を更新しました。'
                          : san + ' を指しました。もう一度考えてみましょう。',
                      )
                      await finishReview(r.key, san, ok)
                    }
              }
            />
          )}
          <div className="panel">
            <h2>{r.note}</h2>{!r.choice && !r.written && <p className="cue">盤の駒を選び、移動先を押して解き直しましょう。</p>}
            <p role="status">{msg}</p>
            {r.lesson > 0 && (
              <Link to={'/lesson/' + r.lesson}>関連講義を読む →</Link>
            )}
          </div>
        </div>
      )}
      {items.length ? (
        items.map((i) => (
          <button
            className="rowLink"
            key={i.key}
            onClick={() => {
              setKey(i.key)
              setPlayed([])
              setWritten('')
              setShowModel(false)
              setSolved(false)
              setMsg('')
            }}
          >
            {i.choice || i.written
              ? i.note
              : i.lesson
                ? lessons[i.lesson - 1].title
                : '棋譜から保存した局面'}
            <span>
              {i.due <= Date.now()
                ? '復習する'
                : new Date(i.due).toLocaleDateString('ja-JP') + ' に復習'}{' '}
              →
            </span>
          </button>
        ))
      ) : (
        <div className="panel">
          <h2>復習する局面はまだありません</h2>
          <p>講義の演習で迷った局面はここに集まります。</p>
          <Link to="/lessons">講義一覧へ →</Link>
        </div>
      )}
    </>
  )
}
function mastery(
  p: import('./domain').Progress,
  attempts: Parameters<typeof chapterInsights>[0],
) {
  const records = attempts.filter((a) => (a.topic ?? a.id) === p.id)
  if (!records.length) return p.step || p.seconds ? '学習中' : '未学習'
  if (!records.some((a) => a.kind === 'board' && a.ok && !a.hint))
    return '学習中'
  const applied = records.some((a) => a.kind === 'workshop' && a.ok && !a.hint)
  if (
    !applied ||
    !p.labSolved ||
    p.firstScore === undefined ||
    Math.max(p.firstScore, score(p.answers)) < 80
  )
    return '基礎理解'
  const later = records.some(
    (a) =>
      a.reviewKey &&
      a.ok &&
      a.time >= Math.min(...records.map((r) => r.time)) + 86400000,
  )
  return later &&
    score(
      records
        .slice()
        .sort((a, b) => a.time - b.time)
        .slice(-5)
        .map((a) => a.ok && !a.hint),
    ) >= 80
    ? '習熟'
    : '実践可能'
}
export function History() {
  const p = useLiveQuery(() => db.progress.toArray(), []) ?? [],
    a = useLiveQuery(() => db.attempts.toArray(), []) ?? [],
    games = useLiveQuery(() => db.games.count(), []) ?? 0
  return (
    <>
      <header className="pageHead">
        <div>
          <p className="eyebrow">LEARNING RECORD</p>
          <h1>学習記録</h1>
          <p>受講履歴から講義に戻れます。記録の書き出しは設定から行えます。</p>
        </div>
      </header>
      <div className="stats">
        {[
          ['修了講義', p.filter((x) => x.complete).length + ' / 48'],
          [
            '学習時間',
            Math.floor(p.reduce((n, x) => n + x.seconds, 0) / 60) + ' 分',
          ],
          ['演習正答率', a.length ? score(a.map((x) => x.ok)) + '%' : '—'],
          ['保存対局', games + ' 局'],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="sectionHead">
        <h2>章別の進捗</h2>
      </div>
      {chapters.map((c, i) => {
        const n = p.filter(
          (x) => Math.floor((x.id - 1) / 6) === i && x.complete,
        ).length
        return (
          <div className="rowLink" key={c}>
            <span>
              第{i + 1}章　{c}
            </span>
            <progress value={n} max={6} />
            <b>{n} / 6</b>
          </div>
        )
      })}
      <div className="sectionHead">
        <h2>重点的に復習する分野</h2>
      </div>
      {chapterInsights(a).length ? (
        chapterInsights(a)
          .slice(0, 3)
          .map((s) => (
            <Link
              className="rowLink"
              key={s.chapter}
              to={'/lesson/' + s.lesson}
            >
              <b>{s.title}</b>
              <span>
                {s.attempts} 回の回答中、誤答 {s.errors} 回・ヒント使用{' '}
                {s.hints} 回　→
              </span>
            </Link>
          ))
      ) : (
        <p>誤答やヒントの利用が記録されると、関連講義を表示します。</p>
      )}
      <div className="sectionHead">
        <h2>受講履歴</h2>
      </div>
      {p.length ? (
        p
          .sort((a, b) => b.updated - a.updated)
          .map((x) => (
            <Link key={x.id} className="rowLink" to={'/lesson/' + x.id}>
              {lessons[x.id - 1].title}
              <span>
                {x.manual
                  ? '手動修了'
                  : x.complete
                    ? '修了'
                    : x.step === 2
                      ? '確認問題'
                      : '受講中'}{' '}
                <small>習熟度　{mastery(x, a)}</small>
                {x.firstScore !== undefined && (
                  <small>初回 {x.firstScore}%</small>
                )}
                {x.answers.length > 0 && (
                  <small>
                    {x.sitting ? '再挑戦' : '今回'} {score(x.answers)}%
                  </small>
                )}
              </span>
            </Link>
          ))
      ) : (
        <p>まだ受講記録はありません。</p>
      )}
    </>
  )
}
function EngineNotice({ title, file }: { title: string; file: string }) {
  const [text, setText] = useState('')
  return (
    <details
      onToggle={async (event) => {
        if (!event.currentTarget.open || text) return
        try {
          const response = await fetch(file)
          if (!response.ok) throw new Error(String(response.status))
          setText(await response.text())
        } catch (error) {
          console.error(file, error)
          setText('文書を開けません。設定を開き直して再度お試しください。')
        }
      }}
    >
      <summary>{title}</summary>
      <pre className="engineNotice">{text || '読み込み中…'}</pre>
    </details>
  )
}

export function Settings({
  light,
  toggle,
}: {
  light: boolean
  toggle: () => void
}) {
  const [msg, setMsg] = useState('')
  async function backup() {
    const blob = new Blob([JSON.stringify(await exportData())], {
        type: 'application/json',
      }),
      a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'chess-academy-backup.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      <header className="pageHead">
        <div>
          <p className="eyebrow">PREFERENCES</p>
          <h1>設定</h1><p>学習記録はこの端末に保存されます。復元の前に現在の記録を書き出しましょう。</p>
        </div>
      </header>
      <div className="settings panel">
        <h2>表示</h2>
        <button onClick={toggle}>
          {light ? 'ダーク' : 'ライト'}テーマに切り替え
        </button>
        <h2>学習データ</h2>
        <p>
          記録はこの端末・ブラウザの IndexedDB
          に保存されます。別の端末へ移すときはバックアップを使用してください。
        </p>
        <div className="toolbar">
          <button onClick={() => void backup()}>JSON を書き出す</button>
          <label className="fileBtn">
            バックアップを復元
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (
                  !f ||
                  !confirm('学習記録をバックアップの内容で置き換えますか？')
                )
                  return
                try {
                  await importData(JSON.parse(await f.text()))
                } catch {
                  setMsg(
                    'ファイルを復元できませんでした。既存の記録は保持されています。',
                  )
                  return
                }
                // Play saves a finished snapshot again if its game is missing.
                // A live game belongs to this device and is outside the backup.
                try {
                  const match = localStorage.getItem('academy-match')
                  if (match && JSON.parse(match)?.result)
                    localStorage.removeItem('academy-match')
                  setMsg('復元しました。')
                } catch {
                  setMsg('復元しましたが、端末に残った対局情報を確認できませんでした。')
                }
              }}
            />
          </label>
        </div>
        <button
          onClick={async () => {
            if (confirm('学習記録・対局・復習をすべて初期化しますか？')) {
              await db.transaction('rw', db.tables, async () => {
                for (const t of db.tables) await t.clear()
              })
              localStorage.removeItem('academy-match')
              setMsg('学習記録を初期化しました。')
            }
          }}
        >
          学習記録を初期化
        </button>
        {location.protocol !== 'academy:' && <Offline />}
        <h2>解析エンジン</h2>
        <p>
          Stockfish 19 lite
          single（GPLv3）。解析は端末内で実行します。AI講師の外部APIは使用していません。
        </p>
        <EngineNotice title="ライセンスを読む" file="/engine/COPYING.txt" />
        {location.protocol === 'academy:' ? (
          <EngineNotice title="対応するソースコード" file="/licenses/stockfish.txt" />
        ) : (
          <a
            href="https://github.com/nmrugg/stockfish.js/tree/v19.0.1"
            target="_blank"
            rel="noreferrer"
          >
            対応するソースコード
          </a>
        )}
        {msg && <p role="status">{msg}</p>}
      </div>
    </>
  )
}
