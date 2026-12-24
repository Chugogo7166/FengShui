import { spawn } from 'node:child_process'
import { resolve, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { layoutServer } from './scripts/layout-server'
import { levelServer } from './scripts/level-server'

function devModeUrls():Plugin{
  return {
    name:'dev-mode-urls',
    configureServer(server){
      server.httpServer?.once('listening',()=>{
        const base=server.resolvedUrls?.local[0]
        if(!base)return
        server.config.logger.info('\n  遊玩模式:     '+new URL('/',base).href)
        server.config.logger.info('  介面編輯模式: '+new URL('/?layout',base).href+'\n')
      })
    },
  }
}

export default defineConfig({
  base:'./',
  build:{target:'es2022'},
  server:{host:'127.0.0.1',watch:{ignored:['**/public/layout-art/**']}},
  plugins:[devModeUrls(),layoutServer(),levelServer(),{
    name:'watch-production-art',
    configureServer(server){
      const folders=['assets/raw','assets/reference'].map(folder=>resolve(folder))
      server.watcher.add(folders)
      let timer:ReturnType<typeof setTimeout>|undefined
      let running=false
      let pending=false
      const rebuild=()=>{
        if(running){pending=true;return}
        pending=false;running=true
        const child=spawn(process.execPath,['scripts/assets.mjs'],{stdio:'inherit',windowsHide:true})
        child.once('exit',()=>{running=false;if(pending)rebuild()})
        child.once('error',error=>{running=false;server.config.logger.error(error.message)})
      }
      server.watcher.on('all',(_event,file)=>{
        if(!file.endsWith('.png')||!folders.some(folder=>resolve(file).startsWith(folder+sep)))return
        clearTimeout(timer);timer=setTimeout(rebuild,150)
      })
    },
  }],
})
