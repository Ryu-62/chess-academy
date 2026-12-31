import { describe, it, expect } from 'vitest'
import { lessons } from '../src/content/lessons'
import { position } from '../src/domain'
describe('全8章の教材', () => {
  it('固定IDと章の数', () => {
    expect(lessons.map((l) => l.id)).toEqual(
      Array.from({ length: 48 }, (_, i) => i + 1),
    )
    for (let ch = 0; ch < 8; ch++)
      expect(lessons.filter((l) => l.chapter === ch)).toHaveLength(6)
  })
  for (const l of lessons)
    it(l.title, () => {
      const game = position(l.fen, l.line)
      if (l.line.at(-1)?.endsWith('#')) expect(game.isCheckmate()).toBe(true)
      expect(l.choices[l.correct]).toBeTruthy()
      expect(new Set(l.choices).size).toBe(3)
      expect(l.body.length).toBeGreaterThan(45)
    })
})

import { workshops } from '../src/content/workshops'
it('全48回に独立した応用実習', () => expect(workshops).toHaveLength(48))
for (const w of workshops)
  it('応用：' + w.title, () => {
    for (const path of w.paths) {
      const g = position(w.fen, path)
      if (path.at(-1)?.endsWith('#')) expect(g.isCheckmate()).toBe(true)
    }
  })

import { cases } from '../src/content/cases'
it('局面判断48題の参照と正答', () => {
  expect(cases.map((c) => c.id)).toEqual(lessons.map((l) => l.id))
  for (const c of cases) {
    expect(c.body.length).toBeGreaterThan(65)
    expect(new Set(c.choices).size).toBe(3)
    expect(c.choices[c.correct]).toBeTruthy()
  }
})

it('教材の手番と王の位置、SANの王手・詰み表記', () => {
  for (const l of [
    ...lessons.map((l) => ({ title: l.title, fen: l.fen, paths: [l.line] })),
    ...workshops,
  ]) {
    for (const path of l.paths) {
      const game = position(l.fen)
      const previous = game.turn() === 'w' ? 'b' : 'w'
      const king = game.findPiece({ color: previous, type: 'k' })[0]
      expect(game.isAttacked(king, game.turn()), l.title).toBe(false)
      for (const san of path) {
        const move = game.move(san)
        expect(move.san, l.title).toBe(san)
      }
    }
  }
})

import { mateFen, kingApproach } from '../src/MateStudy'
it('発展問題の2手メイトを全合法応手に対して証明する', () => {
  const g = position(mateFen)
  expect(g.moves().some((s) => s.endsWith('#'))).toBe(false)
  g.move(kingApproach)
  const replies = g.moves()
  expect(replies.sort()).toEqual(['Kh7', 'a5'])
  for (const reply of replies) {
    g.move(reply)
    const mates = g.moves().filter((s) => s.endsWith('#'))
    expect(mates.length).toBeGreaterThan(0)
    for (const san of mates) {
      g.move(san)
      expect(g.isCheckmate()).toBe(true)
      g.undo()
    }
    g.undo()
  }
})

import { seminars, accepts } from '../src/content/seminars'
import { exams } from '../src/content/exams'
for (const s of seminars)
  it(s.title, () => {
    expect(position(s.fen, s.line).history()).toEqual(s.line)
    expect(accepts(s.fen, s.line[0], s.line[0], s.rule)).toBe(true)
  })
for (const q of exams)
  it(q.key, () => {
    expect(position(q.fen, [q.san]).history()[0]).toBe(q.san)
    expect(accepts(q.fen, q.san, q.san, q.rule)).toBe(true)
  })

import { assessment } from '../src/content/assessment'
it('全評価フォームの問題数・参照・手番を検証する', () => {
  expect(new Set(seminars.map((s) => s.key)).size).toBe(seminars.length)
  for (const l of lessons) {
    for (const sitting of [0, 1]) {
      const { questions, board } = assessment(l, sitting)
      expect(questions.length + 1).toBe(
        l.id % 6 === 0 ? 13 : l.id === 2 ? 7 : l.id <= 6 ? 6 : 5,
      )
      expect(new Set(questions.map((q) => q.question)).size).toBe(
        questions.length,
      )
      expect(position(board.fen, [board.san]).history()[0]).toBe(board.san)
    }
  }
  for (const { fen } of [...seminars, ...exams]) {
    const g = position(fen)
    expect(
      g.isAttacked(
        g.findPiece({ color: g.turn() === 'w' ? 'b' : 'w', type: 'k' })[0],
        g.turn(),
      ),
      fen,
    ).toBe(false)
    expect(g.isGameOver(), fen).toBe(false)
  }
})

import { sectionsFor, comparisons } from '../src/content/comparisons'
it('比較実習は異なるテーマを参照し、各講の記述に具体的な解説がある', () => {
  expect(comparisons.map((c) => c.id)).toEqual(
    lessons.slice(6).map((l) => l.id),
  )
  for (const l of lessons) {
    const sections = sectionsFor(l.id)
    expect(new Set(sections.map((s) => s.key)).size).toBe(sections.length)
    expect(sections.length).toBeGreaterThanOrEqual(3)
  }
})

import { lectures } from '../src/content/lectures'
it('後半42講の専用解説は各講に二段落ずつ対応する', () => {
  expect(lectures.map((l) => l.id)).toEqual(lessons.slice(6).map((l) => l.id))
  expect(new Set(lectures.map((l) => l.title)).size).toBe(42)
  expect(lectures.every((l) => l.first.length > 0 && l.second.length > 0)).toBe(
    true,
  )
})

it('王手でも設問の駒・着地点を満たす必要がある',()=>{
 const q=exams[5]
 expect(accepts(q.fen,'Rh2+',q.san,q.rule)).toBe(false)
 expect(accepts(q.fen,'Ra1+',q.san,q.rule)).toBe(true)
 const s=seminars.find(s=>s.title==='色の違う標的')!
 expect(accepts(s.fen,'Bb2+',s.line[0],s.rule)).toBe(true)
})

it('第24講の解説演習で王手になる昇格をすべて認める', () => {
  const s = seminars.find((item) => item.id === 24)!
  const accepted = position(s.fen)
    .moves()
    .filter((san) => accepts(s.fen, san, s.line[0], s.rule))
  expect(accepted.sort()).toEqual(['b8=Q+', 'b8=R+'])
  for (const san of accepted)
    expect(position(s.fen, [san]).moves().sort()).toEqual(['Kg7', 'Kh7'])
})

it('第46講では d5 を支える二つのポーンのうち e ポーンを指定する', () => {
  const s = seminars.find((item) => item.id === 46)!
  expect(s.task).toContain('e ポーン')
  for (const san of ['e6', 'c6'] as const) {
    expect(position(s.fen, [san]).attackers('d5', 'b')).toContain(san)
    expect(accepts(s.fen, san, s.line[0], s.rule)).toBe(san === 'e6')
  }
})
