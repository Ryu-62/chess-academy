import { useState } from 'react'
import { questions, studyHelp, type Question } from './tutor'
import type { Lesson } from './content/lessons'
export function Tutor({ lesson, fen }: { lesson: Lesson; fen: string }) {
  const [q, setQ] = useState<Question>('局面の読み方'),
    [answer, setAnswer] = useState(''),
    [loading, setLoading] = useState(false)
  const demo = import.meta.env.VITE_TUTOR_DEMO === '1'
  async function ask() {
    if (!demo) {
      setAnswer(studyHelp(q, fen, lesson))
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/tutor-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: lesson.id, fen, question: q }),
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) throw Error()
      const data = await res.json()
      if (typeof data.answer !== 'string') throw Error()
      setAnswer(data.answer)
    } catch {
      setAnswer('模擬講師に接続できませんでした。' + studyHelp(q, fen, lesson))
    } finally {
      setLoading(false)
    }
  }
  return (
    <details className="panel study">
      <summary>講義について質問する</summary>
      <p>
        {demo
          ? '模擬講師を使用しています。'
          : '教材と盤面に基づく、端末内の解説です。'}
      </p>
      <label>
        質問
        <select
          value={q}
          onChange={(e) => {
            setQ(e.target.value as Question)
            setAnswer('')
          }}
        >
          {questions.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <button disabled={loading} onClick={() => void ask()}>
        {loading ? '確認中…' : '解説を読む'}
      </button>
      {answer && <p role="status">{answer}</p>}
    </details>
  )
}
