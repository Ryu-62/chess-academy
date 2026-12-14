import path from 'node:path'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => '/' + path.relative('dist', path.join(f.parentPath, f.name)).split(path.sep).join('/'))
  .sort()
const hash = createHash('sha256')
for (const url of files) {
  hash.update(url)
  hash.update(await readFile('dist' + url))
}
const name = 'chess-academy-' + hash.digest('hex').slice(0, 16)
await writeFile(
  'dist/sw.js',
  `
const cacheName=${JSON.stringify(name)};
const files=${JSON.stringify(files)};
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files.map(url=>new Request(url,{cache:'reload'}))))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('chess-academy-')&&key!==cacheName)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==location.origin||event.request.method!=='GET')return;
 const path=event.request.mode==='navigate'?'/index.html':url.pathname;
 if(files.includes(path))event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(path))||fetch(event.request)));
});
`,
)
