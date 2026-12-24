import { levelPicture } from '../board/picture'
import { t } from '../i18n'
import { steam } from '../platform/steam'
import { publish } from '../platform/steam/workshop'
import { button, el, letterText } from '../screens/dom'
import { modal } from '../screens/router'
import { pack } from './code'
import type { Draft } from './drafts'
import { claimLevel } from '../state/progress'

/** The last step: put the level on the Workshop, or hand it over as a code. */
export function publishDialog(nav: { stage: HTMLElement }, draft: Draft, change: (draft: Draft) => void) {
  const { level } = draft, picture = levelPicture(level,{ width: 620, height: 420 }).canvas
  const code = el('textarea','level-code'), status = el('p','publish-status')
  code.readOnly = true
  claimLevel(draft.id)
  code.setAttribute('aria-label',t('editor.code'))
  status.setAttribute('role','status')
  code.onfocus = () => code.select()
  void pack(draft).then(text => { code.value = text })
  const share = (next: Draft, key: string) => { draft = next; change(draft); status.textContent = t(key) }
  const upload = button(draft.steamPublished ? 'community.steamUpdate' : 'community.steamPublish',async () => {
    upload.disabled = true
    status.textContent = t('community.loading')
    try {
      const result = await publish(draft)
      if (!result) return
      share({ ...draft, steamId: result.id, steamPublished: result.published || draft.steamPublished, ...(result.published ? { published: level } : {}) },
        result.agreement ? 'community.agreement' : result.published ? 'community.published' : 'community.error')
      if (result.agreement) await steam?.('open',{ id: result.id })
    } catch { status.textContent = t('community.error') } finally { upload.disabled = false }
  },'primary')
  const copy = button('editor.copyCode',async () => {
    try { await navigator.clipboard.writeText(code.value) } catch { code.select(); document.execCommand('copy') }
    share({ ...draft, published: level },'editor.copied')
  },steam ? '' : 'primary')
  const brief = level.brief ? el('p','publish-brief',[letterText(level.brief.text)]) : null
  modal(nav.stage,'editor.publishTitle',el('div','publish-sheet',[
    el('figure','publish-picture',[picture]),
    el('section','',[el('h3','marker pen',[draft.title]),el('p','',[t('community.by',{ name: draft.author || t('editor.someone') })]),brief,
      ...(steam ? [upload] : []),el('p','publish-about',[t('editor.codeAbout')]),code,copy,status]),
  ]),'publish')
}
