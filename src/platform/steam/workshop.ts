import { levelPicture } from '../../board/picture'
import type { Draft } from '../../editor/drafts'
import { steam, type Publication } from './index'

/** Uploads a draft to the Workshop, with a picture of its opening board. */
export async function publish({ steamId, level, title, description, author }: Draft) {
  if (!steam) return
  const { canvas, done } = levelPicture(level,{ width: 640, height: 360, pad: 26, paper: '#fff2e2' })
  await done
  return steam<Publication>('publish',{ id: steamId, level, title, description, author, preview: canvas.toDataURL('image/png').split(',')[1] })
}
