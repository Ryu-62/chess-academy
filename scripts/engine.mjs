import { copyFile, mkdir } from 'node:fs/promises'
const out = 'public/engine'
await mkdir(out, { recursive: true })
for (const ext of ['js', 'wasm']) {
  const name = 'stockfish-19-lite-single.' + ext
  await copyFile('node_modules/stockfish/bin/' + name, out + '/' + name)
}
await copyFile('node_modules/stockfish/Copying.txt', out + '/COPYING.txt')
