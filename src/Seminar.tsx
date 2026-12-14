import { useState } from 'react'
import { lectures } from './content/lectures'
import { comparisons, sectionsFor } from './content/comparisons'
import { debriefs } from './content/debriefs'
import { readings } from './content/reading'
import { Board } from './Board'
import { accepts, seminars } from './content/seminars'
import { position, type Progress } from './domain'
import { changeProgress, recordAnswer } from './db'
export function Seminar({ p }: { p: Progress }) {
  const sections = sectionsFor(p.id)
  const [open, setOpen] = useState(p.section !== undefined)
  if (!sections.length) return null
  const lecture = lectures.find((l) => l.id === p.id)
  const reading = readings[p.id - 1],
    discussion =
      debriefs[p.id - 1] ?? comparisons.find((c) => c.id === p.id)?.reading
  const index = p.section ?? 0,
    s = sections[index] ?? sections[0]
  return (
    <section className="panel study">
      {lecture && (
        <>
          <h2>{lecture.title}</h2>
          <p>{lecture.first}</p>
          <p>{lecture.second}</p>
        </>
      )}
      {reading && (
        <>
          <h2>{reading[0]}</h2>
          <p>{reading[1]}</p>
          <p>{reading[2]}</p>
          <details>
            <summary>考えてから開く　{reading[3]}</summary>
            <p>{reading[4]}</p>
          </details>
        </>
      )}
      {discussion && (
        <>
          <h3>{discussion[0]}</h3>
          <p>{discussion[1]}</p>
          <WrittenCheck
            p={p}
            prompt={discussion[2]}
            model={discussion[3]}
            section={sections[0]}
          />
        </>
      )}
      <h3>解説とミニ演習</h3>
      <button
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          if (!open && p.section === undefined)
            void changeProgress(p.id, (x) => {
              x.section = 0
            })
        }}
      >
        {open ? '閉じる' : '解説盤を開く'} · {index + 1} / {sections.length}
      </button>{' '}
      <small>
        演習済み {sections.filter((s) => p.seminarDone?.includes(s.key)).length}{' '}
        / {sections.length}
      </small>
      {open && (
        <>
          <div className="tabs">
            {sections.map((item, i) => (
              <button
                key={item.key}
                aria-pressed={index === i}
                onClick={() =>
                  void changeProgress(p.id, (x) => {
                    x.section = i
                  })
                }
              >
                {item.id !== p.id ? '比較 · ' : ''}
                {item.title}
              </button>
            ))}
          </div>
          <Example key={s.key} s={s} lessonId={p.id} />
        </>
      )}
    </section>
  )
}
function Example({
  s,
  lessonId,
}: {
  s: (typeof seminars)[number]
  lessonId: number
}) {
  const [moves, setMoves] = useState<string[]>([]),
    [message, feedback] = useState(''),
    [hint, setHint] = useState(0),
    [choice, setChoice] = useState(''),
    [explore, setExplore] = useState(false)
  const game = position(s.fen, moves),
    first = position(s.fen, [s.line[0]]).history({ verbose: true })[0]
  async function submit(san: string) {
    const ok = accepts(s.fen, san, s.line[0], s.rule)
    const after = position(s.fen, [san])
    const reply = after.moves().find((m) => m.includes('x')) ?? after.moves()[0]
    feedback(
      ok
        ? san +
            ' は条件を満たしています。解説例 ' +
            s.line[0] +
            ' では、' +
            s.body
        : san +
            ' は合法手です。' +
            (reply
              ? '相手には ' + reply + ' という応手があります。'
              : '終局です。') +
            ' 条件を見直しましょう。',
    )
    if (ok) setMoves([san])
    const accepted = position(s.fen)
      .moves()
      .filter((m) => accepts(s.fen, m, s.line[0], s.rule))
    await recordAnswer(
      lessonId,
      'board',
      san,
      ok,
      hint > 0,
      (x) => {
        if (ok) x.seminarDone = [...new Set([...(x.seminarDone ?? []), s.key])]
      },
      ok && !hint
        ? undefined
        : {
            key: s.key,
            lesson: s.id,
            fen: s.fen,
            san: s.line[0],
            accepted,
            note: s.task,
            count: 0,
            due: Date.now(),
            edition: 2,
          },
      s.id,
    )
  }
  return (
    <div className="workbench">
      <div>
        <Board
          game={game}
          arrow={
            hint >= 3 && !moves.length ? [first.from, first.to] : undefined
          }
          onMove={
            explore
              ? (san) => setMoves([...moves, san])
              : moves.length
                ? undefined
                : submit
          }
          highlight={hint >= 2 ? [first.from] : []}
        />
        <div className="toolbar">
          <button
            onClick={() => {
              setExplore(false)
              setMoves([])
              feedback('')
              setHint(0)
            }}
          >
            開始位置
          </button>
          <button
            onClick={() =>
              setMoves(
                s.line.slice(
                  0,
                  moves[0] && moves[0] !== s.line[0] ? 1 : moves.length + 1,
                ),
              )
            }
            disabled={
              explore ||
              (moves.length >= s.line.length && moves[0] === s.line[0])
            }
          >
            例を一手進める
          </button>
          <button
            disabled={!moves.length}
            onClick={() => {
              setMoves(moves.slice(0, -1))
              feedback('')
            }}
          >
            一手戻す
          </button>
          <button
            aria-pressed={explore}
            onClick={() => {
              setExplore(!explore)
              feedback('')
              if (explore) setMoves([])
            }}
          >
            {explore ? '演習に戻る' : '別の手順を試す'}
          </button>
          <span>{moves.join(' ')}</span>
        </div>
      </div>
      <div>
        <h3>{s.title}</h3>
        <p>{s.body}</p>
        <h3>{s.task}</h3>
        <button disabled={hint >= 4} onClick={() => setHint(hint + 1)}>
          手がかり {hint}/4
        </button>
        {hint > 0 && (
          <p>
            {
              [
                '',
                '手番と相手の王の位置を確かめます。',
                '強調した駒の利きをたどります。',
                '例の着地点は ' + first.to + ' です。',
                first.san + '。' + s.body,
              ][hint]
            }
          </p>
        )}
        <p aria-live="polite">{message}</p>
        <fieldset>
          <legend>{s.question}</legend>
          {[...s.choices]
            .sort((a, b) => a.localeCompare(b, 'ja'))
            .map((c) => (
              <button
                key={c}
                disabled={choice === s.choices[s.correct]}
                onClick={async () => {
                  const ok = c === s.choices[s.correct]
                  await recordAnswer(
                    s.id,
                    'quiz',
                    c,
                    ok,
                    false,
                    () => {},
                    ok
                      ? undefined
                      : {
                          key: s.key + '-choice',
                          edition: 2,
                          note: s.question,
                          fen: s.fen,
                          san: s.line[0],
                          lesson: s.id,
                          count: 0,
                          due: Date.now(),
                          choice: {
                            choices: s.choices,
                            answer: s.choices[s.correct],
                            why: s.body,
                          },
                        },
                  )
                  setChoice(c)
                }}
              >
                {c}
              </button>
            ))}
          {choice && (
            <p aria-live="polite">
              {choice === s.choices[s.correct]
                ? '正解。'
                : 'この答えを盤面でもう一度確かめましょう。'}
              {s.body}
            </p>
          )}
        </fieldset>
      </div>
    </div>
  )
}

function WrittenCheck({
  p,
  prompt,
  model,
  section,
}: {
  p: Progress
  prompt: string
  model: string
  section: (typeof seminars)[number]
}) {
  const [value, setValue] = useState(p.writtenNote ?? ''),
    [show, setShow] = useState(false),
    [message, setMessage] = useState('')
  const criteria =
    '模範解答と照らし、局面で確認できる事実と、そこから導いた結論を一つずつ挙げられたかを自己評価します。'
  async function save(ok: boolean) {
    await recordAnswer(
      p.id,
      'written',
      value,
      ok,
      false,
      (x) => {
        x.writtenNote = value
      },
      ok
        ? undefined
        : {
            key: 'written-' + p.id,
            lesson: p.id,
            edition: 2,
            fen: section.fen,
            san: section.line[0],
            note: prompt,
            count: 0,
            due: Date.now(),
            written: { model, criteria },
          },
    )
    setMessage(
      ok ? '自己評価を保存しました。' : 'この記述問題を復習に登録しました。',
    )
  }
  return (
    <details>
      <summary>自分の言葉で説明する</summary>
      <label>
        {prompt}
        <textarea
          maxLength={12000}
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setMessage('')
          }}
        />
      </label>
      <button disabled={!value.trim()} onClick={() => setShow(true)}>
        模範解答と照合
      </button>
      {show && (
        <>
          <p>{model}</p>
          <p>{criteria}</p>
          <button
            disabled={!value.trim() || !!message}
            onClick={() => void save(true)}
          >
            根拠を説明できた
          </button>
          <button
            disabled={!value.trim() || !!message}
            onClick={() => void save(false)}
          >
            要復習
          </button>
          <p aria-live="polite">{message}</p>
        </>
      )}
    </details>
  )
}
