import 'fake-indexeddb/auto'
import { it, expect } from 'vitest'
import { Chess } from 'chess.js'
import { outcome, position, score } from '../src/domain'
import { changeProgress, db, exportData, importData } from '../src/db'
it('合法手・アンパッサン・昇格', () => {
  const g = new Chess()
  expect(g.moves()).toHaveLength(20)
  for (const m of ['e4', 'a6', 'e5', 'd5', 'exd6']) g.move(m)
  expect(g.get('d5')).toBeUndefined()
  expect(g.get('d6')?.color).toBe('w')
  expect(
    position('8/P6k/8/8/8/8/8/K7 w - - 0 1', ['a8=N']).get('a8')?.type,
  ).toBe('n')
})
it('ステイルメイトと詰み', () => {
  expect(outcome(new Chess('7k/5Q2/5K2/8/8/8/8/8 b - - 0 1'))).toContain(
    'ステイル',
  )
  expect(outcome(new Chess('7k/6Q1/5K2/8/8/8/8/8 b - - 0 1'))).toContain(
    '白の勝ち',
  )
})
it('3回反復は申告、5回は自動', () => {
  const g = new Chess()
  for (let i = 1; i <= 4; i++) {
    for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8']) g.move(m)
    if (i === 2) {
      expect(g.isThreefoldRepetition()).toBe(true)
      expect(outcome(g)).toBe('')
    }
  }
  expect(outcome(g)).toContain('5回')
})
it('80%合格境界', () => {
  expect(score([true, true, true, true, false])).toBe(80)
  expect(score([])).toBe(0)
})
it('復元失敗で既存データを失わない', async () => {
  await changeProgress(3, (p) => {
    p.board = true
  })
  const original = await exportData()
  await expect(
    importData({
      ...original,
      progress: [...original.progress, ...original.progress],
    }),
  ).rejects.toThrow()
  expect(await db.progress.get(3)).toMatchObject({ board: true })
  await importData(original)
  expect(await exportData()).toEqual(original)
})

import { studyHelp } from '../src/tutor'
import { lessons } from '../src/content/lessons'
import { chapterInsights } from '../src/insights'
it('不正な応用実習の途中手順を復元しない', async () => {
  const data = await exportData()
  const p = { ...data.progress[0], labMoves: ['garbage'] }
  await expect(importData({ ...data, progress: [p] })).rejects.toThrow()
  expect(await exportData()).toEqual(data)
})
it('章末試験で間違えた設問の出典を苦手分野に反映', () => {
  const [s] = chapterInsights([
    {
      key: '1',
      id: 6,
      kind: 'quiz',
      answer: 'wrong',
      ok: false,
      hint: false,
      time: 1,
      topic: 3,
    },
  ])
  expect(s.lesson).toBe(3)
  expect(s.errors).toBe(1)
})
it('ローカル講師が開始局面と詰みを区別する', () => {
  expect(studyHelp('局面の読み方', new Chess().fen(), lessons[0])).toContain(
    '20 手',
  )
  expect(
    studyHelp('局面の読み方', '7k/6Q1/5K2/8/8/8/8/8 b - - 0 1', lessons[0]),
  ).toContain('チェックメイト')
})

import { canPossiblyMateOnTime } from '../src/domain'
import { inspectGame, decision } from '../src/evidence'
import { finishReview } from '../src/db'
it('時間切れ時のメイト不能と相手の補助駒を区別する', () => {
  const test = (fen: string) => canPossiblyMateOnTime(new Chess(fen), 'w')
  expect(test('7k/q7/8/8/8/8/8/KN6 w - - 0 1')).toBe(false)
  expect(test('7k/p7/8/8/8/8/8/KN6 w - - 0 1')).toBe(true)
  expect(test('7k/8/8/8/8/8/8/KNN5 w - - 0 1')).toBe(true)
})
it('実戦の結果・手番・応手を検証し表記差を吸収する', () => {
  const moves = '1. f3 e5 2. g4 Qh4# 0-1'
  const pgn = '[Result "0-1"]\n\n' + moves
  expect(inspectGame('[Event "changed"]\n' + pgn).signature).toBe(
    inspectGame(pgn).signature,
  )
  expect(() => inspectGame(pgn.replaceAll('0-1', '1-0'))).toThrow()
  expect(() => decision(pgn, 1, 'e4', 'e5', true)).toThrow()
  expect(() => decision(pgn, 2, 'e5', 'Nf6', true)).toThrow()
  expect(() => decision(pgn, 4, 'Qh4#', '', true)).not.toThrow()
})
it('復習で正誤と再回答日時を記録し、誤答は当日再出題', async () => {
  await db.review.put({
    key: 'spaced',
    lesson: 1,
    fen: new Chess().fen(),
    san: 'e4',
    note: 'd筋と区別する',
    due: 0,
    count: 0,
  })
  await finishReview('spaced', 'e4', true)
  expect((await db.review.get('spaced'))!.count).toBe(1)
  await finishReview('spaced', 'e3', false)
  const r = await db.review.get('spaced')
  expect(r?.due).toBe(r?.lastAnswered)
  expect(r?.count).toBe(0)
})
import { startingPosition } from '../src/domain'
it('入力局面の権利と直前の手に矛盾がないかを調べる', () => {
  expect(() => startingPosition('4k3/8/8/8/8/8/8/4K3 w K - 0 1')).toThrow()
  expect(() => startingPosition('4k3/8/8/8/8/8/8/K3R3 w - - 0 1')).toThrow()
  expect(() => startingPosition('4k3/8/8/8/8/8/8/4K3 w - e6 0 1')).toThrow()
  expect(() =>
    startingPosition('4k3/8/8/4p3/8/8/8/4K3 w - e6 0 1'),
  ).not.toThrow()
})
it('同時回答の進捗書き込みを両方保持する', async () => {
  await Promise.all([
    changeProgress(48, (p) => {
      p.writtenNote = '根拠'
    }),
    changeProgress(48, (p) => {
      p.section = 0
    }),
  ])
  expect(await db.progress.get(48)).toMatchObject({
    writtenNote: '根拠',
    section: 0,
  })
})
