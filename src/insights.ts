import { chapters, lessons } from './content/lessons'
import type { z } from 'zod'
import type { attemptSchema } from './domain'
export function chapterInsights(attempts: z.infer<typeof attemptSchema>[]) {
  const stats = chapters.map((title, i) => ({
    title,
    chapter: i,
    attempts: 0,
    errors: 0,
    hints: 0,
    lesson: 0,
    last: 0,
  }))
  for (const a of attempts) {
    const id = a.topic ?? a.id,
      chapter = stats[lessons[id - 1].chapter]
    chapter.attempts++
    if (!a.ok) chapter.errors++
    if (a.hint) chapter.hints++
    if ((!a.ok || a.hint) && a.time >= chapter.last) {
      chapter.last = a.time
      chapter.lesson = id
    }
  }
  return stats
    .filter((x) => x.lesson)
    .sort(
      (a, b) =>
        (b.errors + b.hints) / b.attempts - (a.errors + a.hints) / a.attempts ||
        b.last - a.last,
    )
}
