import { Chess } from 'chess.js'
import { z } from 'zod'
export const score = (answers: boolean[]) =>
  answers.length
    ? Math.round((100 * answers.filter(Boolean).length) / answers.length)
    : 0
export function position(fen: string, moves: string[] = []) {
  const game = new Chess(fen)
  for (const move of moves) game.move(move)
  return game
}
export function outcome(game: Chess) {
  if (game.isCheckmate())
    return game.turn() === 'w'
      ? '黒の勝ち（チェックメイト）'
      : '白の勝ち（チェックメイト）'
  if (game.isStalemate()) return '引き分け（ステイルメイト）'
  if (game.isInsufficientMaterial()) return '引き分け（戦力不足）'
  // Threefold and 50 moves permit a claim. Fivefold and 75 moves end automatically.
  if (Number(game.fen().split(' ')[4]) >= 150) return '引き分け（75手）'
  const seen = new Map<string, number>()
  const history = game.history({ verbose: true })
  for (const fen of [
    history[0]?.before ?? game.fen(),
    ...history.map((m) => m.after),
  ]) {
    const key = fen.split(' ').slice(0, 4).join(' ')
    const n = (seen.get(key) ?? 0) + 1
    if (n >= 5) return '引き分け（同一局面5回）'
    seen.set(key, n)
  }
  return ''
}
export const progressSchema = z.object({
  id: z.number().int().min(1).max(48),
  firstScore: z.number().min(0).max(100).optional(),
  sitting: z.number().int().nonnegative().optional(),
  shuffleSeed: z.number().int().optional(),
  section: z.number().int().min(0).max(3).optional(),
  writtenNote: z.string().max(12000).optional(),
  seminarDone: z.array(z.string()).max(12).optional(),
  questionOrder: z.boolean().optional(),
  basicMove: z.string().optional(),
  demoPly: z.number().int().nonnegative().optional(),
  step: z.number().int().min(0).max(4),
  board: z.boolean(),
  answers: z.array(z.boolean()).max(13),
  complete: z.boolean(),
  manual: z.boolean(),
  updated: z.number(),
  seconds: z.number().nonnegative(),
  version: z.literal(1),
  labMoves: z.array(z.string()).max(40).default([]),
  labSolved: z.boolean().default(false),
  reflection: z.string().max(12000).default(''),
  decision: z
    .object({
      ply: z.number().int().positive(),
      candidate: z.string(),
      reply: z.string(),
      blackName: z.string(),
    })
    .optional(),
  evidence: z.string().max(200000).default(''),
})
export type Progress = z.infer<typeof progressSchema>

export const attemptSchema = z.object({
  key: z.string(),
  id: z.number().int().min(1).max(48),
  kind: z.enum(['board', 'quiz', 'workshop', 'written']),
  answer: z.string(),
  ok: z.boolean(),
  hint: z.boolean(),
  time: z.number(),
  reviewKey: z.string().optional(),
  topic: z.number().int().min(1).max(48).optional(),
})
export const reviewSchema = z
  .object({
    key: z.string(),
    lines: z.array(z.array(z.string()).min(1).max(40)).min(1).optional(),
    written: z.object({ model: z.string(), criteria: z.string() }).optional(),
    lastAnswered: z.number().optional(),
    edition: z.number().int().optional(),
    choice: z
      .object({
        choices: z.array(z.string()).min(2),
        answer: z.string(),
        why: z.string(),
      })
      .optional(),
    fen: z.string(),
    san: z.string(),
    accepted: z.array(z.string()).optional(),
    note: z.string(),
    lesson: z.number().int().min(0).max(48),
    due: z.number(),
    count: z.number().int().nonnegative(),
  })
  .superRefine((r, ctx) => {
    try {
      if (r.lines) for (const line of r.lines) position(r.fen, line)
      if (r.choice && !r.choice.choices.includes(r.choice.answer)) throw Error()
      for (const san of [r.san, ...(r.accepted ?? [])]) position(r.fen, [san])
    } catch {
      ctx.addIssue({
        code: 'custom',
        message: '復習局面または手順に誤りがあります',
      })
    }
  })
export type Review = z.infer<typeof reviewSchema>
export const evaluationSchema = z.object({
  move: z.string(),
  score: z.number(),
  mate: z.boolean(),
  depth: z.number().int().nonnegative(),
  pv: z.array(z.string()).min(1),
})
export const analysisSchema = z.object({
  engine: z.literal('Stockfish 19 lite'),
  depth: z.number().int().positive(),
  positions: z.record(z.string(), z.array(evaluationSchema).min(1).max(3)),
})
export const gameSchema = z
  .object({
    id: z.string(),
    pgn: z.string(),
    fen: z.string(),
    result: z.string(),
    date: z.number(),
    side: z.enum(['w', 'b']),
    level: z.number().int().min(0).max(20),
    analysis: analysisSchema.optional(),
  })
  .superRefine((g, ctx) => {
    try {
      new Chess(g.fen)
      const chess = new Chess()
      if (g.pgn) chess.loadPgn(g.pgn)
      if (g.pgn && chess.fen() !== g.fen) throw Error()
      if (g.analysis) {
        const history = chess.history({ verbose: true }),
          fens = [history[0]?.before ?? g.fen, ...history.map((m) => m.after)]
        for (const [ply, lines] of Object.entries(g.analysis.positions)) {
          const fen = fens[Number(ply)]
          if (!fen) throw Error()
          for (const e of lines) {
            position(fen, [e.move])
            position(fen, e.pv)
          }
        }
      }
    } catch {
      ctx.addIssue({ code: 'custom', message: '棋譜と局面が一致しません' })
    }
  })
export type RecordGame = z.infer<typeof gameSchema>
export const backupSchema = z.object({
  version: z.literal(1),
  progress: z.array(progressSchema),
  attempts: z.array(attemptSchema),
  games: z.array(gameSchema),
  review: z.array(reviewSchema),
})
// Material-only impossibility cases. This does not solve arbitrary blocked positions.
export function canPossiblyMateOnTime(g: Chess, side: 'w' | 'b') {
  const pieces = g
    .board()
    .flat()
    .filter((p) => p && p.type !== 'k')
  const own = pieces.filter((p) => p?.color === side),
    enemy = pieces.filter((p) => p?.color !== side)
  if (!own.length || g.isInsufficientMaterial()) return false
  if (
    own.every((p) => p?.type === 'b') &&
    pieces.every((p) => p?.type !== 'p' && p?.type !== 'n')
  ) {
    const colors = new Set(
      pieces
        .filter((p) => p?.type === 'b')
        .map((p) => g.squareColor(p!.square)),
    )
    if (colors.size === 1) return false
  }
  if (
    own.length === 1 &&
    own[0]?.type === 'n' &&
    enemy.every((p) => p?.type === 'q')
  )
    return false
  return true
}

export function startingPosition(fen: string) {
  const g = new Chess(fen)
  const previous = g.turn() === 'w' ? 'b' : 'w'
  const king = g.findPiece({ color: previous, type: 'k' })[0]
  if (g.isAttacked(king, g.turn()))
    throw Error('手番でない側の王が王手されています。')
  const [, turn = 'w', rights = '-', ep = '-'] = fen.trim().split(/\s+/)
  for (const [flag, color, corner] of [
    ['K', 'w', 'h1'],
    ['Q', 'w', 'a1'],
    ['k', 'b', 'h8'],
    ['q', 'b', 'a8'],
  ] as const) {
    if (!rights.includes(flag)) continue
    const rook = g.get(corner),
      king = g.get(color === 'w' ? 'e1' : 'e8')
    if (
      rook?.type !== 'r' ||
      rook.color !== color ||
      king?.type !== 'k' ||
      king.color !== color
    )
      throw Error('配置とキャスリング権が一致しません。')
  }
  if (ep !== '-') {
    const file = ep[0]
    const pawn = g.get(
      (file + (turn === 'w' ? '5' : '4')) as import('chess.js').Square,
    )
    if (
      pawn?.type !== 'p' ||
      pawn.color !== previous ||
      g.get(ep as import('chess.js').Square) ||
      g.get((file + (turn === 'w' ? '7' : '2')) as import('chess.js').Square)
    )
      throw Error('アンパッサンの対象ポーンを確認してください。')
  }
  return g
}
