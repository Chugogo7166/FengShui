import { levelPicture } from '../board/picture'
import { t } from '../i18n'
import { steam } from '../platform/steam'
import { publish } from '../platform/steam/workshop'
import { button, el, letterText } from '../screens/dom'
import { modal } from '../screens/router'
import { pack } from './code'
import { amendDraft, findDraft, removeDraft, removed, storeDraft, type Draft } from './drafts'
import { claimLevel } from '../state/progress'

/** What came of an upload. `version` is the `updated` of the draft that was sent. */
type Sent = { agreement: boolean; published: boolean; saved: boolean; version: number; change: Partial<Draft> }
type Errand = 'upload' | 'hide' | 'delete'
const last = new Map<string,{ errand: Errand; turn: Promise<unknown> }>()
/**
 * What the maker asks of Steam for one draft happens one after another, in the order it was asked. Asking for the same
 * thing again joins the one that waits: two uploads would make two Workshop items.
 */
function inLine<T>(id: string, errand: Errand, task: () => Promise<T>): Promise<T> {
  const before = last.get(id)
  if (before?.errand === errand) return before.turn as Promise<T>
  const turn: Promise<T> = (before?.turn ?? Promise.resolve()).then(task,task).finally(() => { if (last.get(id)?.turn === turn) last.delete(id) })
  last.set(id,{ errand, turn })
  return turn
}
/** Everything asked of Steam for this draft that it has yet to answer. */
export const pending = (id: string) => last.get(id)
/** Sends a draft to Steam and stores what comes of it, whatever is on screen by then. */
export const upload = (draft: Draft) => inLine(draft.id,'upload',async (): Promise<Sent | 'unsaved' | undefined> => {
  if (removed(draft.id)) throw new Error('The draft is gone')
  const now = findDraft(draft.id), steamId = now?.steamId ?? draft.steamId
  // A new Workshop item is only made when its number can be kept: without it the maker could never change or hide it.
  if (steam && !steamId && !(now ? amendDraft(draft.id,{}) : storeDraft(draft))) return 'unsaved'
  const result = await publish({ ...draft, steamId })
  if (!result) return
  const steamPublished = result.published || (findDraft(draft.id) ?? draft).steamPublished
  const change = { steamId: result.id, steamPublished, ...(result.published ? { published: draft.level } : {}) }
  return { agreement: result.agreement, published: result.published, saved: amendDraft(draft.id,change), version: draft.updated, change }
})
/** Hides the Workshop item of a draft, and with `remove` deletes the draft once Steam has done so. */
export const takeDown = (id: string, remove = false) => inLine(id,remove ? 'delete' : 'hide',async () => {
  const steamId = findDraft(id)?.steamId
  if (!steam || !steamId) return false
  await steam('unpublish',{ id: steamId })
  if (remove) removeDraft(id)
  else amendDraft(id,{ steamPublished: false })
  return true
})

/** The last step: put the level on the Workshop, or hand it over as a code. `change` hears what publishing decides. */
export function publishDialog(nav: { stage: HTMLElement }, draft: Draft, change: (change: Partial<Draft>) => void) {
  const { level } = draft, picture = levelPicture(level,{ width: 620, height: 420 }).canvas
  const code = el('textarea','level-code'), status = el('p','publish-status')
  code.readOnly = true
  claimLevel(draft.id)
  code.setAttribute('aria-label',t('editor.code'))
  status.setAttribute('role','status')
  code.onfocus = () => code.select()
  const share = (next: Partial<Draft>, key: string) => { draft = { ...draft, ...next }; change(next); status.textContent = t(key) }
  const send = async () => {
    sender.disabled = true
    status.textContent = t('community.loading')
    try {
      const sent = await upload(draft)
      if (!sent) return
      if (sent === 'unsaved') { status.textContent = t('editor.saveFailed'); return }
      share(sent.change,sent.agreement ? 'community.agreement' : !sent.published ? 'community.error' : !sent.saved ? 'editor.saveFailed' : sent.version === draft.updated ? 'community.published' : 'community.publishedBefore')
      if (sent.agreement) await steam?.('open',{ id: sent.change.steamId })
    } catch { status.textContent = t('community.error') } finally { sender.disabled = false }
  }
  const sender = button(draft.steamPublished ? 'community.steamUpdate' : 'community.steamPublish',send,'primary')
  if (pending(draft.id)?.errand === 'upload') void send()
  const copy = button('editor.copyCode',async () => {
    if (!code.value) return
    try { await navigator.clipboard.writeText(code.value) } catch { code.select(); document.execCommand('copy') }
    amendDraft(draft.id,{ published: level })
    share({ published: level },'editor.copied')
  },steam ? '' : 'primary')
  copy.disabled = true
  void pack(draft).then(text => { code.value = text; copy.disabled = false })
  const brief = level.brief ? el('p','publish-brief',[letterText(level.brief.text)]) : null
  modal(nav.stage,'editor.publishTitle',el('div','publish-sheet',[
    el('figure','publish-picture',[picture]),
    el('section','',[el('h3','marker pen',[draft.title]),el('p','',[t('community.by',{ name: draft.author || t('editor.someone') })]),brief,
      ...(steam ? [sender] : []),el('p','publish-about',[t('editor.codeAbout')]),code,copy,status]),
  ]),'publish')
}
