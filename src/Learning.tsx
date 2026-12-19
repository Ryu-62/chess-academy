import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Repeat2,
  Lightbulb,
} from 'lucide-react'
import { chapters, lessons, type Lesson } from './content/lessons'
import { cases } from './content/cases'
import { Workshop } from './Workshop'
import { MateStudy } from './MateStudy'
import { Tutor } from './Tutor'
import { assessment } from './content/assessment'
import { Seminar } from './Seminar'
import { accepts } from './content/seminars'
import { StudyGuide } from './StudyGuide'
import { Board, names } from './Board'
import { changeProgress, db, recordAnswer, fresh } from './db'
import { position, score } from './domain'
import { coaching } from './content/coaching'

function basicRule(l: Lesson) {
  return l.id === 24
    ? 'promotionCheck'
    : l.line[0].endsWith('#')
      ? 'mate'
      : 'exact'
}

export function lessonReview(l: Lesson) {
  return {
    key: 'lesson-' + l.id,
    lesson: l.id,
    fen: l.fen,
    san: l.line[0],
    edition: 2,
    accepted: position(l.fen)
      .moves()
      .filter((san) => accepts(l.fen, san, l.line[0], basicRule(l))),
    note: l.task,
    due: Date.now(),
    count: 0,
  }
}
export const number = (n: number) => String(n).padStart(2, '0')
export function Curriculum({ drills = false }: { drills?: boolean }) {
  const [chapter, setChapter] = useState(
    Math.max(
      0,
      Math.min(
        7,
        Number(new URLSearchParams(location.search).get('chapter')) - 1,
      ),
    ) || (drills && !location.search ? 1 : 0),
  )
  const progress = useLiveQuery(() => db.progress.toArray(), []) ?? []
  return (
    <>
      <header className="pageHead">
        <div>
          <p className="eyebrow">{drills ? 'PRACTICE' : 'CURRICULUM'}</p>
          <h1>{drills ? '戦術・盤面演習' : '講義一覧'}</h1>
          <p>
            {drills
              ? '局面を選んで、盤上で一手を確かめる。'
              : '初めてなら第1章の01から順番に。各章の最後に章末試験があります。'}
          </p>
        </div>
      </header>
      <div className="tabs">
        {chapters.map((c, i) => (
          <button
            key={c}
            className={chapter === i ? 'active' : ''}
            onClick={() => setChapter(i)}
          >
            {number(i + 1)} {c}
          </button>
        ))}
      </div>
      <div className="sectionHead">
        <h2>
          第{chapter + 1}章　{chapters[chapter]}
        </h2>
        <span>
          {
            progress.filter(
              (p) => p.complete && lessons[p.id - 1]?.chapter === chapter,
            ).length
          }{' '}
          / 6 講義修了
        </span>
      </div>
      <div className="lessonGrid">
        {lessons
          .filter((l) => l.chapter === chapter)
          .map((l) => (
            <Link
              className="lessonTile"
              key={l.id}
              to={drills ? '/drill/' + l.id : '/lesson/' + l.id}
            >
              <span className="eyebrow">
                {number(l.id)} / {l.concept}
              </span>
              <h3>{l.title}</h3>
              <p>{l.goal}</p>
              <div>
                {progress.find((p) => p.id === l.id)?.complete
                  ? '修了'
                  : drills
                    ? '演習に進む'
                    : progress.some((p) => p.id === l.id)
                      ? '続きから学ぶ'
                      : '講義を開く'}{' '}
                <ArrowRight size={16} />
              </div>
            </Link>
          ))}
      </div>
    </>
  )
}
export function LessonRoute({ drill = false }: { drill?: boolean }) {
  const id = Number(useParams().id),
    l = lessons[id - 1]
  return l ? (
    <LessonView key={id + String(drill)} l={l} drill={drill} />
  ) : (
    <Link to="/lessons">講義一覧へ戻る</Link>
  )
}
// A reload can abort the IndexedDB transaction immediately after a click.
async function persistLessonStep(id: number) {
  const key = 'academy-step-' + id
  const pending = sessionStorage.getItem(key)
  if (!pending) return
  if (/^[0-4]:[0-4]$/.test(pending)) {
    const [from, to] = pending.split(':').map(Number)
    await changeProgress(id, (entry) => {
      if (entry.step === from) {
        entry.step = to
        entry.demoPly = 0
        if (to === 2 && !entry.answers.length) entry.questionOrder = true
        entry.shuffleSeed ??= Math.floor(Math.random() * 1000000)
      }
    })
  }
  if (sessionStorage.getItem(key) === pending) sessionStorage.removeItem(key)
}

function LessonView({ l, drill }: { l: Lesson; drill: boolean }) {
  const stored = useLiveQuery(
    () => db.progress.get(l.id).then((p) => p ?? fresh(l.id)),
    [l.id],
  )
  const ply =
    drill || stored?.step !== 0
      ? 0
      : Math.min(stored.demoPly ?? 0, l.line.length)
  const [flipped, setFlip] = useState(false),
    [hint, setHint] = useState(0),
    [msg, setMsg] = useState(''),
    [drillMove, setDrillMove] = useState(l.line[0]),
    [drillDone, setDrillDone] = useState(false),
    [mark, setMark] = useState(true),
    [running, setRunning] = useState(false),
    [experienced, setExperienced] = useState(false),
    [free, setFree] = useState(false),
    [sandbox, setSandbox] = useState<string[]>([])
  useEffect(() => {
    if (!drill)
      void persistLessonStep(l.id).catch(() =>
        setMsg('受講位置を保存できませんでした。'),
      )
  }, [drill, l.id])
  useEffect(() => {
    let since = Date.now()
    const flush = () => {
      const now = Date.now(),
        s = Math.floor((now - since) / 1000)
      since = now
      if (s > 0 && s <= 65)
        void changeProgress(l.id, (p) => {
          p.seconds += s
        })
    }
    const visibility = () => {
      if (document.hidden) flush()
      since = Date.now()
    }
    const tick = setInterval(() => {
      if (!document.hidden) flush()
    }, 30000)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', visibility)
      if (!document.hidden) flush()
    }
  }, [l.id])
  useEffect(() => {
    if (!running || ply >= l.line.length) return
    const timer = window.setTimeout(() => {
      void changeProgress(l.id, (entry) => {
        entry.demoPly = ply + 1
      }).catch(() => {
        setRunning(false)
        setMsg('実演の位置を保存できませんでした。')
      })
      if (ply + 1 >= l.line.length) setRunning(false)
    }, 2200)
    return () => window.clearTimeout(timer)
  }, [running, ply, l.line.length, l.id])
  if (!stored) return <p>教材を読み込み中…</p>
  const p = stored,
    step = drill ? 1 : p.step,
    exam = l.id % 6 === 0,
    form = assessment(l, p.sitting ?? 0),
    quiz = p.questionOrder
      ? [...form.questions].sort((a, b) => rank(a.question) - rank(b.question))
      : form.questions,
    idx = p.answers.length,
    question = quiz[idx],
    finalBoard = idx === quiz.length ? form.board : undefined
  const board = position(
    l.fen,
    free
      ? sandbox
      : step === 1
        ? (drill ? drillDone : p.board)
          ? [drill ? drillMove : (p.basicMove ?? l.line[0])]
          : []
        : l.line.slice(0, ply),
  )
  const moves = position(l.fen, l.line).history({ verbose: true })
  const first = moves[0]
  const demo = moves[Math.max(0, ply - 1)]
  const guide = step === 0 && !free && mark ? moves[ply] : undefined
  const beginner = l.id === 1 && !experienced
  const stage = [
    '講義と盤面例',
    '指し手演習',
    exam ? '章末試験' : '理解度確認',
    '学習結果',
    '応用実習',
  ]
  function rank(value: string) {
    let n = (p.shuffleSeed ?? l.id) + (p.sitting ?? 0)
    for (const c of value) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
    return n >>> 0
  }
  function setPly(index: number) {
    void changeProgress(l.id, (entry) => {
      entry.demoPly = index
    }).catch(() => setMsg('実演の位置を保存できませんでした。'))
  }
  function next(n: number) {
    setMsg('')
    window.scrollTo(0, 0)
    setRunning(false)
    setFree(false)
    sessionStorage.setItem('academy-step-' + l.id, p.step + ':' + n)
    void persistLessonStep(l.id).catch(() =>
      setMsg('受講位置を保存できませんでした。'),
    )
  }
  async function play(san: string) {
    if (free) {
      setSandbox([...sandbox, san])
      return
    }
    const tried = position(l.fen, [san]).history({ verbose: true })[0]
    const ok = accepts(l.fen, san, l.line[0], basicRule(l))
    await recordAnswer(
      l.id,
      'board',
      san,
      ok,
      hint > 0,
      (x) => {
        if (ok && !drill) {
          x.board = true
          x.basicMove = san
        }
      },
      !ok || hint ? lessonReview(l) : undefined,
    )
    setMsg(
      ok
        ? san !== l.line[0]
          ? basicRule(l) === 'promotionCheck'
            ? '正解。ルークも横に利くので、昇格と同時に王手になります。'
            : san + ' も正解です。王手を受けた側に合法手が残っていません。'
          : '正解。' + l.why
        : san +
            ' は合法手です。' +
            (tried.from !== first.from
              ? '今回は ' +
                first.from +
                ' の' +
                names[first.piece] +
                'を使ってみましょう。'
              : tried.to !== first.to
                ? '駒は合っています。' +
                  (l.id === 1
                    ? '今の手は1マス。初めて動かすポーンは前が空いていれば2マス進めます。'
                    : '今回は ' + first.to + ' を目指しましょう。')
                : basicRule(l) === 'promotionCheck'
                  ? '横に攻撃できるルークかクイーンなら、黒王に王手がかかります。'
                  : '昇格先は' + names[first.promotion!] + 'を選びましょう。'),
    )
    if (ok) {
      setDrillDone(true)
      setDrillMove(san)
    }
  }
  async function answer(i: number) {
    const ok = i === question.correct
    await recordAnswer(
      l.id,
      'quiz',
      question.choices[i],
      ok,
      false,
      (x) => {
        if (x.answers.length === idx) x.answers.push(ok)
      },
      ok
        ? undefined
        : {
            ...lessonReview(lessons[question.id - 1]),
            key: 'quiz-' + question.id + '-' + question.question,
            edition: 2,
            note: question.question,
            choice: {
              choices: question.choices,
              answer: question.choices[question.correct],
              why: question.body,
            },
          },
      question.id,
    )
    setMsg(
      (ok
        ? '正解。'
        : '正答は「' + question.choices[question.correct] + '」。') +
        question.body,
    )
  }
  const doneBoard = drill ? drillDone : p.board
  return (
    <>
      <header className="classHead">
        <Link
          className="back"
          to={(drill ? '/drills' : '/lessons') + '?chapter=' + (l.chapter + 1)}
        >
          <ArrowLeft size={15} /> {drill ? '演習一覧' : '講義一覧'}
        </Link>
        <span>
          第{l.chapter + 1}章 {chapters[l.chapter]}　／　第{l.id}講・全48講
        </span>
        <h1>{l.title}</h1>
        <Link to="/">ホーム</Link>
      </header>
      {!drill && (
        <div className="steps">
          {[0, 1, 4, 2, 3].map((i, order) => (
            <button
              disabled={
                order > [0, 1, 4, 2, 3].indexOf(p.step) &&
                !(p.complete && !p.manual)
              }
              aria-current={step === i ? 'step' : undefined}
              className={step === i ? 'active' : ''}
              onClick={() => next(i)}
              key={i}
            >
              {order + 1}　{stage[i]}
            </button>
          ))}
        </div>
      )}
      {step === 4 ? (
        <Workshop l={l} p={p} advance={() => next(2)} />
      ) : (
        <div className="workbench">
          <section className="boardPanel">
            <Board
              game={step === 2 && finalBoard ? position(finalBoard.fen) : board}
              flipped={flipped}
              arrow={
                guide
                  ? [guide.from, guide.to]
                  : step === 1 &&
                      !doneBoard &&
                      (hint >= 3 || (beginner && !drill))
                    ? [first.from, first.to]
                    : undefined
              }
              highlight={
                guide
                  ? [guide.from]
                  : step === 1 && !doneBoard && hint >= 2
                    ? [first.from]
                    : []
              }
              onMove={
                step === 2 && finalBoard
                  ? async (san) => {
                      const q = finalBoard,
                        ok = accepts(q.fen, san, q.san, q.rule)
                      await recordAnswer(
                        l.id,
                        'quiz',
                        san,
                        ok,
                        false,
                        (x) => {
                          if (x.answers.length === idx) {
                            x.answers.push(ok)
                            x.firstScore ??= score(x.answers)
                          }
                        },
                        ok
                          ? undefined
                          : {
                              key: q.key,
                              lesson: l.id,
                              edition: 2,
                              fen: q.fen,
                              san: q.san,
                              accepted: position(q.fen)
                                .moves()
                                .filter((m) =>
                                  accepts(q.fen, m, q.san, q.rule),
                                ),
                              note: q.prompt,
                              count: 0,
                              due: Date.now(),
                            },
                      )
                      setMsg(
                        (ok ? '正解。' : 'もう一度盤面を確認しましょう。') +
                          q.why,
                      )
                    }
                  : free || (step === 1 && !doneBoard)
                    ? play
                    : step === 0 && !running && ply < moves.length
                      ? (san) => {
                          if (san === moves[ply].san) {
                            setMsg('')
                            setPly(ply + 1)
                          } else
                            setMsg(
                              '実演では ' +
                                moves[ply].from +
                                ' → ' +
                                moves[ply].to +
                                ' を試してください。別の手は「自由に指す」で試せます。',
                            )
                        }
                      : undefined
              }
              last={
                finalBoard
                  ? []
                  : board
                      .history({ verbose: true })
                      .slice(-1)
                      .flatMap((m) => [m.from, m.to])
              }
            />
            <div className="toolbar">
              <button onClick={() => setFlip(!flipped)}>
                <Repeat2 />
                反転
              </button>
              {step === 0 && !free && (
                <>
                  <button
                    aria-label="前の手"
                    disabled={!ply}
                    onClick={() => {
                      setMsg('')
                      setRunning(false)
                      setPly(ply - 1)
                    }}
                  >
                    <ChevronLeft />
                  </button>
                  <span>
                    {ply} / {l.line.length}
                  </span>
                  <button
                    aria-label="次の手"
                    disabled={ply === l.line.length}
                    onClick={() => {
                      setMsg('')
                      setRunning(false)
                      setPly(ply + 1)
                    }}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
              {step === 0 && !free && (
                <button aria-pressed={mark} onClick={() => setMark(!mark)}>
                  矢印
                </button>
              )}
              {step === 0 && (
                <button
                  onClick={() => {
                    setRunning(false)
                    setMsg('')
                    setSandbox(l.line.slice(0, ply))
                    setFree(!free)
                  }}
                >
                  {free ? '例に戻る' : '自由に指す'}
                </button>
              )}
              {free && (
                <>
                  <button
                    disabled={!sandbox.length}
                    onClick={() => setSandbox(sandbox.slice(0, -1))}
                  >
                    一手戻す
                  </button>
                  <button
                    aria-label="開始局面に戻す"
                    onClick={() => setSandbox([])}
                  >
                    <RotateCcw />
                  </button>
                </>
              )}
            </div>
            {step === 0 && (
              <p className="notation">
                {(free ? sandbox : l.line.slice(0, ply)).join('　') ||
                  '開始局面'}
              </p>
            )}
          </section>
          <section className="panel lessonText">
            {step !== 0 && (
              <p className="eyebrow">
                {stage[step]}　／　{l.concept}
              </p>
            )}
            {step === 0 && (
              <>
                <p className="eyebrow">
                  {free
                    ? '自由練習'
                    : ply
                      ? '実演　' + ply + ' / ' + moves.length
                      : '今日の目標'}
                </p>
                <h2>
                  {free
                    ? '自分の手を試す'
                    : ply
                      ? (demo.color === 'w' ? '白' : '黒') +
                        'の' +
                        names[demo.piece] +
                        '　' +
                        demo.from +
                        ' → ' +
                        demo.to
                      : l.goal}
                </h2>
                {free ? (
                  <p>
                    駒を選んでから行き先を押します。「例に戻る」で実演に戻れます。
                  </p>
                ) : (
                  <>
                    {!ply && l.id === 1 && (
                      <div className="experience">
                        <button
                          aria-pressed={!experienced}
                          onClick={() => setExperienced(false)}
                        >
                          チェスは初めて
                        </button>
                        <button
                          aria-pressed={experienced}
                          onClick={() => setExperienced(true)}
                        >
                          経験あり
                        </button>
                      </div>
                    )}
                    <p className="explain">
                      {!ply
                        ? beginner
                          ? '白と黒が交互に一手ずつ指します。相手の王を攻撃して、逃げる手も守る手もなくせば勝ちです。' +
                            coaching[0]
                          : experienced
                            ? l.body
                            : coaching[l.id - 1]
                        : ply === 1
                          ? beginner
                            ? '白のポーンが e2 から e4 に進みました。今度は黒の番です。'
                            : l.why
                          : l.id === 1
                            ? '黒もポーンを2マス進めました。向かい合った2枚は正面の駒を取れません。次はあなたが白の一手目を試しましょう。'
                            : (demo.captured
                                ? names[demo.captured] + 'を取りました。'
                                : '') +
                              (board.isCheckmate()
                                ? '王手から逃れる手がなく、詰みです。'
                                : board.inCheck()
                                  ? '王手です。相手は王を守る必要があります。'
                                  : (board.turn() === 'w' ? '白' : '黒') +
                                    'の手番になりました。') +
                              (ply === moves.length
                                ? l.practice
                                : '次に動く駒を確かめましょう。')}
                    </p>
                    {!ply && (
                      <p className="cue">
                        {beginner
                          ? 'e 列と数字の 2 が交わるマスが e2 です。'
                          : 'まず' +
                            (first.color === 'w' ? '白' : '黒') +
                            'の' +
                            names[first.piece] +
                            'に注目。'}{' '}
                        {first.from} → {first.to}
                        {first.promotion &&
                          '（' + names[first.promotion] + 'に昇格）'}
                      </p>
                    )}
                    {ply === moves.length && (
                      <p className="cue">
                        {beginner
                          ? '白から見て右手前の明るいマスが h1。盤を反転してもマスの名前は変わりません。'
                          : l.body}
                      </p>
                    )}
                    <div className="lessonActions">
                      <button
                        className={!ply ? 'primary' : ''}
                        onClick={() => {
                          setMsg('')
                          if (ply === moves.length) setPly(0)
                          setRunning(!running)
                        }}
                      >
                        {running
                          ? '一時停止'
                          : ply === moves.length
                            ? 'もう一度見る'
                            : ply
                              ? '続きを再生'
                              : '実演を見る'}
                      </button>
                      <button
                        className={ply ? 'primary' : ''}
                        onClick={() => next(1)}
                      >
                        演習へ進む <ArrowRight />
                      </button>
                    </div>
                    {!running && ply < moves.length && (
                      <small>
                        自分で試すなら、{moves[ply].from} の駒を押してから{' '}
                        {moves[ply].to} を押します。
                      </small>
                    )}
                  </>
                )}
                <details>
                  <summary>詳しい解説と練習のコツ</summary>
                  <p>{l.body}</p>
                  <h3>{cases[l.id - 1].title}</h3>
                  <p>{cases[l.id - 1].body}</p>
                  <p>{l.practice}</p>
                </details>
                <details>
                  <summary>修了条件</summary>
                  <p>
                    基本演習と応用実習を終え、確認問題にすべて回答して80%以上を取りましょう。追加演習は任意です。
                  </p>
                </details>
              </>
            )}
            {step === 1 && (
              <>
                <h3>{l.task}</h3>
                {!doneBoard && (
                  <>
                    <p>駒を選び、移動先を選んでください。</p>
                    <p className="cue">
                      {board.turn() === 'w' ? '白' : '黒'}の番です。
                      {beginner && !drill
                        ? '① e2 の白ポーンを押す　② e4 を押す'
                        : 'ドラッグでも動かせます。'}
                    </p>
                  </>
                )}
                {!doneBoard && (
                  <button onClick={() => setHint(Math.min(4, hint + 1))}>
                    <Lightbulb /> ヒント {hint}/4
                  </button>
                )}
                {hint > 0 && (
                  <p className="note">
                    {hint === 1
                      ? '今回使う駒は' + names[first.piece] + 'です。'
                      : hint === 4
                        ? l.line[0] + '。' + l.why
                        : hint === 2
                          ? '動かす駒の位置：' +
                            position(l.fen, [l.line[0]]).history({
                              verbose: true,
                            })[0].from
                          : '移動先：' +
                            position(l.fen, [l.line[0]]).history({
                              verbose: true,
                            })[0].to}
                  </p>
                )}
                {doneBoard && !msg && (
                  <p className="feedback">
                    {(drill ? drillMove : p.basicMove) === 'c8=R+'
                      ? 'ルークの横の利きで王手です。'
                      : l.why}
                  </p>
                )}
                {doneBoard &&
                  (drill ? (
                    <button
                      onClick={() => {
                        setDrillDone(false)
                        setHint(0)
                        setMsg('')
                      }}
                    >
                      もう一度解く
                    </button>
                  ) : (
                    <button className="primary" onClick={() => next(4)}>
                      応用実習へ <ArrowRight />
                    </button>
                  ))}
              </>
            )}
            {step === 2 && (
              <>
                <p>
                  {idx} / {quiz.length + 1} 問回答済み
                </p>
                {msg && (
                  <p role="status" className="feedback">
                    直前の回答　{msg}
                  </p>
                )}
                {finalBoard ? (
                  <>
                    <h3>{finalBoard.prompt}</h3>
                    <p className="cue">
                      盤上で回答します。
                      {position(finalBoard.fen).turn() === 'w' ? '白' : '黒'}
                      の駒を動かしてください。
                    </p>
                  </>
                ) : question ? (
                  <>
                    <h3>{question.question}</h3>
                    <div className="answers">
                      {question.choices
                        .map((v, i) => ({ v, i }))
                        .sort((a, b) => rank(a.v) - rank(b.v))
                        .map(({ v, i }) => (
                          <button key={v} onClick={() => void answer(i)}>
                            {v}
                          </button>
                        ))}
                    </div>
                  </>
                ) : (
                  <>
                    <h3>得点 {score(p.answers)}%</h3>
                    {score(p.answers) >= 80 && p.board && p.labSolved ? (
                      <button
                        className="primary"
                        onClick={() => {
                          void changeProgress(l.id, (x) => {
                            x.firstScore ??= score(x.answers)
                            x.complete = true
                            x.manual = false
                            x.step = 3
                          })
                          setMsg('')
                        }}
                      >
                        <Check />
                        修了を記録
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          void changeProgress(l.id, (x) => {
                            x.firstScore ??= score(x.answers)
                            x.sitting = (x.sitting ?? 0) + 1
                            x.answers = []
                          })
                          setMsg('')
                        }}
                      >
                        解説を読んでもう一度挑戦
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            {step === 3 && (
              <>
                <h3>講義を修了しました</h3>
                <p>
                  {p.basicMove === 'c8=R+'
                    ? 'ルークで8段目を横に攻撃して王手をかけました。'
                    : l.why}
                </p>
                {l.id < 48 && (
                  <p className="cue">次は「{lessons[l.id].title}」です。</p>
                )}
                <p>
                  理解度確認 {score(p.answers)}%　／　実習課題：{l.practice}
                </p>
                {l.id < 48 ? (
                  <Link className="primary" to={'/lesson/' + (l.id + 1)}>
                    次の講義 <ArrowRight />
                  </Link>
                ) : (
                  <Link className="primary" to="/history">
                    学習記録を見る
                  </Link>
                )}
              </>
            )}
            {msg && step !== 2 && (
              <p className="feedback" role="status">
                {msg}
              </p>
            )}
          </section>
        </div>
      )}
      {step === 0 && (
        <>
          <h2>もっと練習する（任意）</h2>
          <Seminar p={p} />
          {[16, 17].includes(l.id) && (
            <div className="panel">
              <h2>CPUで追い込みから練習する</h2>
              <p>
                まず大駒で盤を区切り、相手が線を越えられないことを確認します。すぐに王手を続けず自王を一歩近づけ、退路を減らします。端に追ったら詰みとステイルメイトの違いを確認してください。
              </p>
              {['8/8/4k3/8/8/8/8/K2X4', '8/8/8/4k3/8/K7/8/6X1'].map((f, i) => (
                <Link
                  className="rowLink"
                  key={f}
                  to={
                    '/play?fen=' +
                    encodeURIComponent(
                      f.replace('X', l.id === 16 ? 'Q' : 'R') + ' w - - 0 1',
                    )
                  }
                >
                  開始局面 {i + 1} でCPUと指す →
                </Link>
              ))}
            </div>
          )}
          <StudyGuide lesson={l} />
          {l.id === 13 && <MateStudy />}
          <Tutor key={board.fen()} lesson={l} fen={board.fen()} />
        </>
      )}
      <div className="sectionHead">
        <h2>同じ章の講義</h2>
      </div>
      <div className="chapterLinks">
        {lessons
          .filter((x) => x.chapter === l.chapter)
          .map((x) => (
            <Link key={x.id} to={'/lesson/' + x.id}>
              {number(x.id)}　{x.title}
            </Link>
          ))}
      </div>
    </>
  )
}
