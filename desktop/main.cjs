const { app, BrowserWindow, dialog, protocol, session } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { readFile } = require('node:fs/promises')

protocol.registerSchemesAsPrivileged([{scheme:'academy',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,codeCache:true}}])
app.setName('Chess Academy')
// Automated acceptance tests must never write to the learner's profile.
const testId = app.commandLine.getSwitchValue('academy-test-profile')
if (app.commandLine.hasSwitch('academy-test-profile')) {
  if (!/^[a-f0-9]{32}$/.test(testId)) throw new Error('Invalid test profile ID')
  app.setPath('userData', path.join(app.getPath('temp'), 'ChessAcademy-test-' + testId))
} else {
  app.setPath('userData', path.join(app.getPath('appData'), 'ChessAcademy'))
}
app.setAppLogsPath()
const logPath=path.join(app.getPath('logs'),'desktop.log')
function log(message){
 try{
  fs.mkdirSync(path.dirname(logPath),{recursive:true})
  if(fs.existsSync(logPath)&&fs.statSync(logPath).size>1024*1024)fs.renameSync(logPath,logPath+'.previous')
  fs.appendFileSync(logPath,new Date().toISOString()+' '+String(message).slice(0,1500)+'\n')
 }catch{ /* A failure to write diagnostics must not prevent startup. */ }
}
const site='academy://local'
const inside=url=>url.startsWith(site+'/')
const assets=path.join(app.getAppPath(),'dist')
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json','.webp':'image/webp','.jpg':'image/jpeg'}
const csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
let win
async function open(){
 const profile=session.defaultSession
 const allowed=new Map()
 function index(dir){
  for(const f of fs.readdirSync(dir,{withFileTypes:true})){
   const filename=path.join(dir,f.name)
   if(f.isDirectory())index(filename)
   else if(f.isFile())allowed.set('/'+path.relative(assets,filename).split(path.sep).join('/'),filename)
  }
 }
 index(assets)
 profile.protocol.handle('academy',async req=>{
  if(!inside(req.url)||req.method!=='GET')return new Response(null,{status:403})
  const route=new URL(req.url).pathname
  const file=allowed.get(route) ?? (/^\/(?:|lessons|drills|lesson\/\d+|drill\/\d+|play|analysis(?:\/[\w-]+)?|review|history|settings)$/.test(route)?allowed.get('/index.html'):null)
  if(!file){log('Asset missing '+route);return new Response(null,{status:404})}
  try{return new Response(await readFile(file),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff'}})}
  catch(err){log(err);return new Response(null,{status:500})}
 })
 profile.webRequest.onBeforeRequest((req,done)=>done({cancel:!inside(req.url)&&!req.url.startsWith('blob:'+site+'/')&&!req.url.startsWith('data:')}))
 profile.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false))
 profile.setPermissionCheckHandler(()=>false)
 win=new BrowserWindow({title:'CHESS ACADEMY',width:1280,height:800,minWidth:750,minHeight:540,autoHideMenuBar:true,backgroundColor:'#181a19',webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,webviewTag:false}})
 win.removeMenu()
 const wc=win.webContents
 wc.setWindowOpenHandler(()=>({action:'deny'}))
 wc.on('will-navigate',(event,url)=>{if(!inside(url))event.preventDefault()})
 wc.on('console-message',(event,level,message)=>{if(event.level==='error'||level===3||level?.level==='error')log(event.message??level?.message??message)})
 wc.on('render-process-gone',(_event,detail)=>{
  log('Renderer stopped '+detail.reason)
  if(win&&!win.isDestroyed()&&dialog.showMessageBoxSync(win,{type:'error',message:'画面が停止しました。ホームを開き直しますか？',detail:logPath,buttons:['ホームを開く','閉じる']})===0)void wc.loadURL(site+'/')
 })
 wc.on('did-fail-load',(_e,code,message,url,main)=>{if(main&&code!==-3){log('Load failed '+code+' '+url);dialog.showErrorBox('画面を開けません',message+'\nログ: '+logPath)}})
 await wc.loadURL(site+'/')
 if(process.platform==="win32" && app.isPackaged && !testId && !app.commandLine.hasSwitch("offline")) void require("./updates.cjs").check(app,win,log)
}
if(!app.requestSingleInstanceLock())app.quit()
else{
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}})
 app.whenReady().then(open).catch(e=>{log(e.stack);dialog.showErrorBox('起動できません',e.message+'\nログ: '+logPath);app.quit()})
 app.on('window-all-closed',()=>app.quit())
}
