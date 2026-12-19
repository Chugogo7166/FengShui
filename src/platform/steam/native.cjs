const path = require('node:path')

function tracking() {
  const koffi = require('koffi')
  const root = path.dirname(require.resolve('steamworks.js'))
  const libraries = {
    win32: ['win64','steam_api64.dll'],
    linux: ['linux64','libsteam_api.so'],
    darwin: ['osx','libsteam_api.dylib'],
  }
  const lib = koffi.load(path.join(root,'dist',...libraries[process.platform]))
  // Interface versions are exported by the Steam SDK bundled with steamworks.js 0.4.
  const ugc = lib.func('void* SteamAPI_SteamUGC_v020()')()
  const utils = lib.func('void* SteamAPI_SteamUtils_v010()')()
  const start = lib.func('uint64_t SteamAPI_ISteamUGC_StartPlaytimeTracking(void*, const uint64_t*, uint32_t)')
  const stop = lib.func('uint64_t SteamAPI_ISteamUGC_StopPlaytimeTracking(void*, const uint64_t*, uint32_t)')
  const completed = lib.func('bool SteamAPI_ISteamUtils_IsAPICallCompleted(void*, uint64_t, _Out_ bool*)')
  const result = lib.func('bool SteamAPI_ISteamUtils_GetAPICallResult(void*, uint64_t, _Out_ void*, int, int, _Out_ bool*)')
  if (!ugc || !utils) throw new Error('Steam UGC interface unavailable')
  async function wait(call, callbackId) {
    if (!call) return false
    for (let attempt = 0; attempt < 200; attempt++) {
      const failed = [false]
      if (completed(utils,call,failed)) {
        const status = Buffer.alloc(4)
        return !failed[0] && result(utils,call,status,4,callbackId,failed) &&
          !failed[0] && status.readInt32LE(0) === 1
      }
      await new Promise(resolve => setTimeout(resolve,50))
    }
    return false
  }
  function invoke(fn,id,callbackId) {
    const data = Buffer.alloc(8)
    data.writeBigUInt64LE(id)
    return wait(fn(ugc,data,1),callbackId)
  }
  return { start: id=>invoke(start,id,3410), stop: id=>invoke(stop,id,3411) }
}
module.exports = { tracking }
