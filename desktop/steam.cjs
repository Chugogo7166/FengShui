const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { tracking } = require('../src/platform/steam/native.cjs')

/** Bytes in a level file; a larger one is neither sent nor opened. */
const largest = 250000
const language = { tchinese:'zh-Hant', schinese:'zh-Hans', english:'en' }
const idFrom = value => {
  if (typeof value !== 'string' || !/^\d{1,20}$/.test(value)) throw new Error('Invalid Workshop id')
  const id = BigInt(value)
  if (id === 0n || id > 0xffffffffffffffffn) throw new Error('Invalid Workshop id')
  return id
}

function connect(appId) {
  if (!Number.isInteger(appId) || appId <= 0) return null
  const steamworks = require('steamworks.js')
  const client = steamworks.init(appId)
  steamworks.electronEnableSteamOverlay()
  let tracker
  try { tracker = tracking() } catch (error) { console.error('Steam playtime binding:',error.message) }
  const { workshop } = client
  const self = String(client.localplayer.getSteamId().steamId64)
  const normalize = item => ({
    id: String(item.publishedFileId), title:item.title, description:item.description,
    author:String(item.owner?.steamId64 ?? ''), plays:Number(item.statistics?.numPlaytimeSessions ?? 0n),
    mine:String(item.owner?.steamId64 ?? '')===self, thumb:item.previewUrl, subscribed:Boolean(workshop.state(item.publishedFileId)&1),
  })
  const queryConfig = { includeLongDescription: true }
  const items = list => list.filter(item => item && !item.banned).map(normalize)
  async function api(name, data = {}) {
    switch (name) {
      case 'list': {
        if (data.subscribed) {
          const all = workshop.getSubscribedItems()
          const size = 50
          const first = (Math.max(1,Math.min(100,Number(data.page)||1))-1)*size
          const query=String(data.query??'').toLowerCase()
          const read=async ids=>ids.length?items((await workshop.getItems(ids,queryConfig)).items):[]
          if (!query) return { items:await read(all.slice(first,first+size)), total:all.length }
          // A search has to look at every subscription before it can be cut into pages.
          const batches=Array.from({ length:Math.ceil(Math.min(all.length,500)/size) },(_,i)=>all.slice(i*size,(i+1)*size))
          const found=(await Promise.all(batches.map(read))).flat().filter(item=>item.title.toLowerCase().includes(query))
          return { items:found.slice(first,first+size), total:found.length }
        }
        const queryId = data.sort==='plays'?18:data.sort==='popular'?0:data.query?11:1
        const page = Math.max(1,Math.min(100,Number(data.page)||1))
        const listing = await workshop.getAllItems(page,queryId,0,appId,appId,{
          ...queryConfig, searchText:typeof data.query==='string'?data.query.slice(0,80):undefined,
        })
        return { items:items(listing.items), total:listing.totalResults }
      }
      case 'detail': {
        const item = await workshop.getItem(idFrom(data.id),queryConfig)
        return item && !item.banned ? normalize(item) : null
      }
      case 'subscribe': await workshop.subscribe(idFrom(data.id)); return true
      case 'unsubscribe': await workshop.unsubscribe(idFrom(data.id)); return true
      case 'open': client.overlay.activateToWebPage('https://steamcommunity.com/sharedfiles/filedetails/?id='+idFrom(data.id)); return true
      case 'trackStart': return tracker ? tracker.start(idFrom(data.id)) : false
      case 'trackStop': return tracker ? tracker.stop(idFrom(data.id)) : false
      case 'load': {
        const id = idFrom(data.id)
        const info = workshop.installInfo(id)
        if (!info || !(workshop.state(id)&4) || workshop.state(id)&8) { workshop.download(id,true); return null }
        const root = await fs.realpath(info.folder)
        const file = await fs.realpath(path.join(root,'level.json'))
        if (path.dirname(file) !== root || (await fs.stat(file)).size>largest) throw new Error('Invalid Workshop payload')
        return JSON.parse(await fs.readFile(file,'utf8'))
      }
      case 'publish': {
        const text = JSON.stringify({level:data.level,author:String(data.author??'').slice(0,30)})
        if (Buffer.byteLength(text)>largest || !data.level?.solution) throw new Error('Missing approved level')
        if (!/^[\w+/=]+$/.test(data.preview ?? '') || data.preview.length>1100000) throw new Error('Invalid preview')
        const staging = await fs.mkdtemp(path.join(os.tmpdir(),'fengshui-workshop-'))
        try {
          const content = path.join(staging,'content'), preview = path.join(staging,'preview.png')
          await fs.mkdir(content)
          await fs.writeFile(path.join(content,'level.json'),text)
          await fs.writeFile(preview,Buffer.from(data.preview,'base64'))
          const item = data.id ? { itemId:idFrom(data.id) } : await workshop.createItem(appId)
          try {
            const result=await workshop.updateItem(item.itemId,{
              title:String(data.title??'').slice(0,90),description:String(data.description??'').slice(0,4000),
              contentPath:content,previewPath:preview,visibility:0,
            },appId)
            return { id:String(result.itemId), agreement:Boolean(result.needsToAcceptAgreement||item.needsToAcceptAgreement), published:true }
          } catch {
            // Keep the allocated ID so a retry updates the same Workshop item.
            return { id:String(item.itemId), agreement:Boolean(item.needsToAcceptAgreement), published:false }
          }
        } finally { await fs.rm(staging,{recursive:true,force:true}) }
      }
      case 'unpublish': await workshop.updateItem(idFrom(data.id),{visibility:2},appId); return true
      default: throw new Error('Unknown Workshop action')
    }
  }
  return {
    api, language:()=>language[client.apps.currentGameLanguage()]??'zh-Hant',
    unlock:id=>client.achievement.activate(id),
    readCloud:name=>client.cloud.isEnabledForAccount()&&client.cloud.isEnabledForApp()&&client.cloud.fileExists(name)?client.cloud.readFile(name):null,
    writeCloud:(name,value)=>client.cloud.isEnabledForAccount()&&client.cloud.isEnabledForApp()&&client.cloud.writeFile(name,value),
  }
}
module.exports = { connect }
