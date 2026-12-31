import { lessons } from './content/lessons'
import { position } from './domain'
import Dexie, { type Table } from 'dexie'
import type { z } from 'zod'
import type { attemptSchema, Progress, RecordGame, Review } from './domain'
export const fresh = (id: number): Progress => ({
  id,
  step: 0,
  board: false,
  answers: [],
  complete: false,
  manual: false,
  updated: Date.now(),
  seconds: 0,
  version: 1,
  labMoves: [],
  labSolved: false,
  reflection: '',
  evidence: '',
})
class Academy extends Dexie {
  progress!: Table<Progress, number>
  attempts!: Table<z.infer<typeof attemptSchema>, string>
  games!: Table<RecordGame, string>
  review!: Table<Review, string>
  constructor() {
    super('chess-academy')
    this.version(1).stores({
      progress: 'id,updated',
      attempts: 'key,id,time',
      games: 'id,date',
      review: 'key,due',
    })
  }
}
export const db = new Academy()
export async function changeProgress(
  id: number,
  update: (p: Progress) => void,
) {
  await db.transaction('rw', db.progress, async () => {
    const item = (await db.progress.get(id)) ?? fresh(id)
    update(item)
    item.updated = Date.now()
    await db.progress.put(item)
  })
}
export async function recordAnswer(
  id: number,
  kind: 'board' | 'quiz' | 'workshop' | 'written',
  answer: string,
  ok: boolean,
  hint: boolean,
  update: (p: Progress) => void,
  review?: Review,
  topic = id,
) {
  await db.transaction('rw', db.attempts, db.progress, db.review, async () => {
    await db.attempts.add({
      key: crypto.randomUUID(),
      id,
      kind,
      answer,
      ok,
      hint,
      topic,
      time: Date.now(),
    })
    await changeProgress(id, update)
    if (review) await db.review.put(review)
  })
}
export async function exportData() {
  return db.transaction('r', db.tables, async () => ({
    version: 1,
    progress: await db.progress.toArray(),
    games: await db.games.toArray(),
    attempts: await db.attempts.toArray(),
    review: await db.review.toArray(),
  }))
}
export async function importData(raw: unknown) {
  const [{ backupSchema }, { workshops }] = await Promise.all([
    import('./domain'),
    import('./content/workshops'),
  ])
  const data = backupSchema.parse(raw)
  for (const p of data.progress) {
    if (p.basicMove !== undefined) position(lessons[p.id - 1].fen, [p.basicMove])
    const lab = workshops[p.id - 1]
    const matches = lab.paths.filter((line) =>
      p.labMoves.every((m, i) => line[i] === m),
    )
    if (
      !matches.length ||
      (p.labSolved &&
        !matches.some((line) => line.length === p.labMoves.length))
    )
      throw new Error('応用実習の保存手順に誤りがあります')
    if (
      p.answers.length >
      (p.id % 6 === 0 ? 13 : p.id === 2 ? 7 : p.id <= 6 ? 6 : 5)
    )
      throw new Error('回答数が講義と一致しません')
  }
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear()
    await db.progress.bulkAdd(data.progress)
    await db.games.bulkAdd(data.games)
    await db.review.bulkAdd(data.review)
    await db.attempts.bulkAdd(data.attempts)
  })
}

export async function finishReview(key: string, answer: string, ok: boolean) {
  await db.transaction('rw', db.review, db.attempts, async () => {
    const item = await db.review.get(key)
    if (!item) return
    const time = Date.now()
    const count = ok ? item.count + 1 : 0
    await db.review.update(key, {
      count,
      lastAnswered: time,
      due: time + (ok ? Math.min(30, 2 ** (count - 1)) : 0) * 86400000,
    })
    if (item.lesson)
      await db.attempts.add({
        key: crypto.randomUUID(),
        id: item.lesson,
        kind: item.written
          ? 'written'
          : item.lines
            ? 'workshop'
            : item.choice
              ? 'quiz'
              : 'board',
        answer,
        ok,
        hint: false,
        time,
        reviewKey: key,
      })
  })
}
