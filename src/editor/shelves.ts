/** Where the level maker finds each piece of furniture. */
const lists = {
  living: 'sofa sofa_small armchair coffee_table tv_stand aquarium spotlight',
  bedroom: 'bed_double bed_single wardrobe dresser aircon',
  kitchen: 'stove sink prep fridge range_hood hanging_cabinet cupboard_light cupboard_red knife_rack dining_table dining_set lamp_candle lamp_round',
  bathroom: 'toilet basin shower bathtub washing_machine',
  study: 'desk bookshelf piano floor_lamp',
  entryway: 'shoe_cabinet shoe_tall screen_half screen_glass screen_full floor_mirror altar shrine storage_box',
  decor: 'plant big_plant lily cactus money_tree cat_tree corner_post',
}
export type Shelf = keyof typeof lists
export const shelves = Object.fromEntries(Object.entries(lists).map(([shelf,names]) => [shelf,names.split(' ')])) as Record<Shelf,string[]>
export const shelfNames = Object.keys(lists) as Shelf[]
