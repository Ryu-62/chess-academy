import { lessons, type Lesson } from './lessons'
import { cases } from './cases'
import { seminars } from './seminars'
import { exams } from './exams'

// A prerequisite is deliberately revisited before testing the current position.
const priorTopics = [
  3, 3, 2, 4, 7, 8, 4, 4, 6, 4, 14, 16, 2, 19, 5, 21, 19, 20, 6, 25, 26, 25, 7,
  26, 3, 2, 14, 2, 14, 31, 8, 37, 4, 7, 39, 37, 40, 25, 38, 39, 5, 43,
]
export function assessment(l: Lesson, sitting: number) {
  const exam = l.id % 6 === 0
  const group = exam ? lessons.slice(l.id - 6, l.id) : [l]
  const related = seminars.filter((s) => s.id === l.id)
  const questions = [
    ...group,
    ...group.map((x) => cases[x.id - 1]),
    ...(!exam ? related : []),
    ...(!exam && l.id > 6 ? [cases[priorTopics[l.id - 7] - 1]] : []),
  ]
  const section =
    sitting % 2 === 1 && related.length === 1
      ? seminars.find((s) => s.id === priorTopics[l.id - 7])!
      : related[sitting % related.length]
  const board = exam
    ? exams[l.chapter * 2 + (sitting % 2)]
    : {
        key: section.key,
        fen: section.fen,
        san: section.line[0],
        rule: section.rule,
        prompt: section.task,
        why: section.body,
      }
  return { questions, board }
}
