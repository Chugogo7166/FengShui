import { levelPicture } from '../board/picture'
import { t } from '../i18n'
import { steam } from '../platform/steam'
import { publish } from '../platform/steam/workshop'
import { button, el, letterText } from '../screens/dom'
import { modal } from '../screens/router'
import { pack } from './code'
import { amendDraft, findDraft, type Draft } from './drafts'
import { claimLevel } from '../state/progress'

/** What came of an upload. `version` is the `updated` of the draft that was sent. */
type Sent = { agreement: boolean; published: boolean; saved: boolean; version: number; change: Partial<Draft> }
const underway = new Map<string,Promise<Sent | undefined>>(), leaving = new Map<string,Promise<boolean>>()
/** The upload of a draft that Steam has yet to answer. */
export const uploading = (id: string) => underway.get(id)
/**
 * Sends a draft to Steam and stores what comes of it, whatever is on screen by then. Asked again before Steam has
 * answered, it joins the first upload: two of them would make two Workshop items.
 */
function upload(draft: Draft) {
  const send = async (): Promise<Sent | undefined> => {
    await leaving.get(draft.id)?.catch(() => {})
    const result = await publish(draft)
    if (!result) return
    const change = { steamId: result.id, steamPublished: result.published || draft.steamPublished, ...(result.published ? { published: draft.level } : {}) }
    return { agreement: result.agreement, published: result.published, saved: amendDraft(draft.id,change), version: draft.updated, change }
  }
  const sent = underway.get(draft.id) ?? send().finally(() => underway.delete(draft.id))
  underway.set(draft.id,sent)
  return sent
}
/** Hides the Workshop item of a draft. Uploads of that draft and this wait for each other. */
export function takeDown(id: string) {
  const hide = async () => {
    await underway.get(id)?.catch(() => {})
    const steamId = findDraft(id)?.steamId
    if (!steamId) return false
    await steam?.('unpublish',{ id: steamId })
    amendDraft(id,{ steamPublished: false })
    return true
  }
  const hidden = hide().finally(() => leaving.delete(id))
  leaving.set(id,hidden)
  return hidden
}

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
      share(sent.change,sent.agreement ? 'community.agreement' : !sent.published ? 'community.error' : !sent.saved ? 'editor.saveFailed' : sent.version === draft.updated ? 'community.published' : 'community.publishedBefore')
      if (sent.agreement) await steam?.('open',{ id: sent.change.steamId })
    } catch { status.textContent = t('community.error') } finally { sender.disabled = false }
  }
  const sender = button(draft.steamPublished ? 'community.steamUpdate' : 'community.steamPublish',send,'primary')
  if (uploading(draft.id)) void send()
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
