const { app, BrowserWindow, ipcMain, session, protocol, net } = require('electron')
const { mkdirSync, readFileSync, writeFileSync, renameSync } = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { connect } = require('./steam.cjs')

const root = path.resolve(__dirname,'..','dist')
const url = 'fengshui://game/index.html'
protocol.registerSchemesAsPrivileged([{scheme:'fengshui',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}])
const appId = Number(process.env.FENGSHUI_STEAM_APP_ID || process.env.SteamAppId)
const saveKeys = new Set(['settings','progress','drafts','works'])
let steam = null
let window
try { steam = connect(appId) }
catch (error) { console.error('Steam initialization:',error.message) }

const allowed = event => event.sender === window?.webContents && event.senderFrame?.url === url
const savePath = key => path.join(app.getPath('userData'),'saves',key+'.json')
/** A save as written below, or null when the game could not read what is inside it. */
function opened(key,read) {
  try {
    const save=JSON.parse(read()), value=JSON.parse(save.value)
    return key!=='progress'||value?.version===1&&value.levels&&typeof value.levels==='object'&&!Array.isArray(value.levels) ? save : null
  } catch { return null }
}
function readSave(key) {
  const local=opened(key,()=>readFileSync(savePath(key),'utf8'))
  const cloud=key==='progress'?opened(key,()=>steam?.readCloud('progress.json')):null
  return (cloud&&cloud.updated>(local?.updated??0)?cloud:local)?.value??null
}
ipcMain.on('game:read',(event,key)=>{
  event.returnValue=allowed(event)&&saveKeys.has(key)?readSave(key):null
})
ipcMain.on('game:write',(event,key,value)=>{
  event.returnValue=false
  if(!allowed(event)||!saveKeys.has(key)||typeof value!=='string'||value.length>5000000)return
  const file=savePath(key)
  try {
    const data=JSON.stringify({updated:Date.now(),value})
    mkdirSync(path.dirname(file),{recursive:true})
    writeFileSync(file+'.tmp',data,'utf8')
    renameSync(file+'.tmp',file)
    event.returnValue=true
    if(key==='progress')steam?.writeCloud('progress.json',data)
  }catch(error){ console.error('Save:',error.message) }
})
ipcMain.on('game:info',event=>{
  event.returnValue=allowed(event)?{language:steam?.language()??app.getLocale(),steam:Boolean(steam)}:null
})
ipcMain.on('game:quit',event=>{if(allowed(event))app.quit()})
ipcMain.on('game:achievement',(event,key)=>{
  if(allowed(event)&&key==='FIRST_COMMISSION') {
    try { steam?.unlock(key) } catch (error) { console.error('Achievement:',error.message) }
  }
})
ipcMain.handle('game:workshop',(event,operation,data)=>{
  if(!allowed(event)||!steam)throw new Error('Workshop unavailable')
  return steam.api(operation,data)
})
app.whenReady().then(()=>{
  protocol.handle('fengshui',request=>{
    const parsed=new URL(request.url)
    const filename=path.resolve(root,'.'+decodeURIComponent(parsed.pathname))
    if(parsed.hostname!=='game'||!filename.startsWith(root+path.sep))return new Response('Not found',{status:404})
    return net.fetch(pathToFileURL(filename).href)
  })
  session.defaultSession.setPermissionRequestHandler((contents,permission,callback)=>callback(contents===window?.webContents&&permission==='fullscreen'))
  window=new BrowserWindow({
    width:1280,height:800,minWidth:960,minHeight:540,backgroundColor:'#edccab',
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false},
  })
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  window.webContents.on('will-navigate',event=>event.preventDefault())
  window.loadURL(url)
})
app.on('window-all-closed',()=>app.quit())
