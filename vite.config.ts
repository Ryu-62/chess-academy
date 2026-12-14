import { defineConfig, loadEnv, type Plugin } from 'vite'
import { z } from 'zod'
import { lessons } from './src/content/lessons.ts'
import { questions, studyHelp } from './src/tutor.ts'
const requestSchema = z.object({
  id: z.number().int().min(1).max(48),
  fen: z.string().max(180),
  question: z.enum(questions),
})
function demoTutor(): Plugin {
  return {
    name: 'local-tutor-demo',
    configureServer(server) {
      server.middlewares.use('/api/tutor-demo', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end('{}')
          return
        }
        try {
          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > 2048) throw Error()
            chunks.push(Buffer.from(chunk))
          }
          const data = requestSchema.parse(
            JSON.parse(Buffer.concat(chunks).toString('utf8')),
          )
          res.end(
            JSON.stringify({
              answer: studyHelp(data.question, data.fen, lessons[data.id - 1]),
              provider: 'local-mock',
            }),
          )
        } catch {
          res.statusCode = 400
          res.end(JSON.stringify({ error: '入力を確認してください。' }))
        }
      })
    },
  }
}
export default defineConfig(({ mode }) => ({
  plugins:
    loadEnv(mode, process.cwd(), 'VITE_').VITE_TUTOR_DEMO === '1'
      ? [demoTutor()]
      : [],
}))
