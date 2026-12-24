import type { Commission } from './commissions'

/** What each rule needs in the home before it has anything to say. */
const needs: Record<string,string> = {
  'ent-02': 'storage_box storage_box', 'ent-05': 'floor_mirror', 'ent-06': 'toilet', 'ent-07': 'toilet', 'plt-03': 'cactus',
  'liv-01': 'sofa', 'liv-02': 'sofa', 'liv-03': 'sofa floor_mirror', 'liv-04': 'sofa spotlight', 'liv-05': 'sofa bookshelf', 'liv-06': 'sofa coffee_table', 'liv-07': 'tv_stand', 'liv-08': 'sofa',
  'dec-01': 'sofa aquarium', 'dec-02': 'stove aquarium', 'dec-03': 'aquarium shrine', 'dec-04': 'aquarium tv_stand', 'dec-05': 'altar',
  'plt-01': 'plant', 'plt-02': 'big_plant sofa', 'plt-04': 'lily bed', 'plt-05': 'stove plant', 'plt-06': 'money_tree',
  'bed-01': 'bed', 'bed-02': 'bed', 'bed-03': 'bed', 'bed-04': 'bed floor_mirror', 'bed-05': 'bed', 'bed-06': 'bed tv_stand', 'bed-07': 'bed',
  'bed-08a': 'bed dresser', 'bed-08b': 'dresser aircon', 'bed-09a': 'wardrobe storage_box storage_box', 'bed-09b': 'bed wardrobe',
  'kit-01': 'stove sink', 'kit-03a': 'stove', 'kit-03b': 'stove', 'kit-04': 'stove hanging_cabinet range_hood', 'kit-05': 'stove floor_mirror', 'kit-06a': 'stove', 'kit-06b': 'knife_rack fridge',
  'kit-07': 'stove', 'kit-08': 'stove', 'kit-10': 'stove', 'din-01': 'table', 'din-02': 'table', 'din-03': 'table', 'din-04': 'table altar', 'din-05a': 'table', 'din-05b': 'table',
  'bth-01': 'toilet', 'bth-03': 'toilet', 'bth-04': 'stove shower', 'bth-05': 'shoe_cabinet', 'bth-06': 'basin',
  'stu-01': 'desk', 'stu-02': 'desk', 'stu-03': 'desk', 'stu-04': 'desk', 'stu-05': 'desk', 'stu-06': 'desk',
}
/** Rules answered by swapping a piece: the last one is the good choice. */
export const swaps: Record<string,string[]> = {
  'ent-03': ['screen_full','screen_glass','screen_half'], 'ent-04': ['shoe_tall','shoe_cabinet'],
  'kit-09': ['cupboard_red','cupboard_light'], 'din-05b': ['lamp_candle','lamp_round'],
}
/** Rules about a jutting wall corner. */
export const corners = ['liv-08','plt-06','din-05a','kit-06a']
export const beamed: Record<string,string> = { 'bed-05': 'bedroom', 'din-01': 'living', 'stu-06': 'study' }
/** A room without these would look empty. */
const essentials: Record<string,string> = { living: 'sofa', kitchen: 'stove sink', bedroom: 'bed', bathroom: 'toilet', study: 'desk' }

export function pieces(commission: Commission, space: Record<string,number>) {
  const rules = commission.rules.split(' '), counts = new Map<string,number>()
  const sized = (name: string) => name === 'sofa' ? (space.living > 44 ? 'sofa' : 'sofa_small')
    : name === 'bed' ? (space.bedroom >= 28 ? 'bed_double' : 'bed_single') : name === 'table' ? (space.living >= 48 ? 'dining_set' : 'dining_table') : name
  const add = (list = '') => {
    const names = list.split(' ').filter(Boolean).map(sized)
    for (const name of new Set(names)) {
      const family = [['sofa','sofa_small'],['bed_single','bed_double'],['dining_table','dining_set'],['shower','bathtub']].find(kinds => kinds.includes(name))
      if (family?.some(other => counts.has(other))) continue
      counts.set(name,Math.max(counts.get(name) ?? 0,names.filter(other => other === name).length))
    }
  }
  add(commission.extra?.replace(/\b(sofa|sofa_small|bed_single|bed_double)\b/g,kind => kind.split('_')[0]))
  for (const rule of rules) add(needs[rule])
  for (const room of Object.keys(space)) add(essentials[room])
  // A swap already brings its own shoe cabinet.
  if (rules.includes('ent-04')) counts.delete('shoe_cabinet')
  return [...counts].flatMap(([furniture,n]) => Array.from({ length: n },(_,i) => ({ furniture, ...i ? { instance: furniture+'-'+(i+1) } : {} })))
}
