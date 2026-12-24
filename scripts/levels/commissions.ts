import type { PlanId } from '../../src/data/plans'

/**
 * The hundred home commissions, ten to a chapter. The first rules of a row are new to the player; the rest review.
 * `extra` is furniture beyond what the rules need. `faults` is how many rules start out broken.
 * `about` names the rules the client's letter in data/source/levels.tsv complains of. They are always broken at the start.
 */
export type Commission = {
  title: string; plan: PlanId; flip?: 'x' | 'y' | 'xy'; rules: string; extra?: string; faults: number; loose?: number; fresh: number; about: string[]
}
const c = (fresh: number, title: string, plan: PlanId, flip: Commission['flip'] | '', rules: string, faults: number, loose = 0, extra = '', about = ''): Commission =>
  ({ fresh, title, plan, ...flip ? { flip } : {}, rules, faults, loose, extra, about: [...new Set([...rules.split(' ').slice(0,fresh),...about.split(' ').filter(Boolean)])] })

/** How many moves must not be enough to solve a level. Past the first chapter, one that only reviews takes three. */
export const tooFew = (n: number, { fresh }: Commission) => n > 10 && !fresh ? 2 : 1
export const chapters: Commission[][] = [
  // 一　初入師門
  [
    c(2,'一室好風水','studio','','liv-01 plt-01',1,1,'tv_stand coffee_table'),
    c(0,'廚居有序','suite','','bed-05 kit-01 kit-10 bed-01 liv-01 plt-01 bed-02 bed-08a kit-07',4,0,'','bed-05 bed-02'),
    c(1,'樑下留白','loft','','din-01 liv-01 plt-01',2,1,'tv_stand'),
    c(2,'玄關藏風','loft','x','ent-01 ent-02 liv-01 plt-01',2,1,'tv_stand coffee_table'),
    c(2,'明鏡安放','twin','','bed-04 ent-05 bed-08a liv-01',3,0,'floor_mirror floor_mirror wardrobe tv_stand'),
    c(1,'安床有靠','twin','x','bed-06 bed-02 bed-01 bed-05',3,1,'sofa_small wardrobe'),
    c(1,'廊道轉彎','corridor','','bth-02 bed-01 liv-01 kit-01',3,0,'basin'),
    c(1,'灶前留步','open','','kit-08 kit-10 kit-01 kit-07 liv-01',3,1,'tv_stand'),
    c(2,'客廳聚氣','scholar','','liv-02 liv-05 liv-01 plt-01 ent-01',3,1,'coffee_table'),
    c(0,'小宅納福','ensuite','','bed-01 bed-02 bed-04 bed-05 bed-06 liv-01 liv-02 plt-01 ent-01',5,1,'wardrobe','bed-05'),
  ],
  // 二　進門見喜
  [
    c(1,'屏風半掩','loft','','ent-03 ent-01 liv-01',2,0,'tv_stand'),
    c(1,'鞋不擋路','foyer','','ent-04 ent-03 ent-02',2,0,'sofa_small tv_stand coffee_table'),
    c(1,'綠葉迎人','foyer','x','plt-03 ent-04 liv-01 plt-01',3,0,'tv_stand'),
    c(2,'開門不見廁','galley','x','ent-07 ent-06 ent-02 liv-01',3,0,'basin stove sink'),
    c(1,'大葉退兩步','scholar','x','plt-02 liv-01 liv-02 plt-01',3,1,'desk tv_stand'),
    c(1,'兩窗錯身','loft','y','din-03 ent-01 din-01 plt-03',3,0,'sofa'),
    c(0,'玄關三件事','foyer','','ent-03 ent-04 ent-05 liv-01 ent-02',4,0,'tv_stand','ent-05'),
    c(0,'轉角有禮','library','','ent-04 plt-03 ent-02 plt-02 liv-01',4,1,'desk coffee_table basin','plt-03'),
    c(0,'風走小路','courtyard','','ent-01 din-03 ent-02 liv-02 kit-10 bed-01',4,1,'sink wardrobe','ent-01'),
    c(0,'迎賓考題','trio','','ent-03 ent-04 plt-03 ent-07 ent-06 liv-01 plt-02 ent-02',5,1,'bed_single stove','ent-06'),
  ],
  // 三　客廳坐定
  [
    c(1,'背後的眼睛','loft','','liv-03 liv-01',2,1,'tv_stand coffee_table'),
    c(1,'頭頂那束光','scholar','','liv-04 liv-01 liv-03',2,1,'desk tv_stand coffee_table'),
    c(1,'茶几退一步','galley','','liv-06 liv-02 liv-01',2,1,'tv_stand stove sink'),
    c(1,'財位要安靜','twin','','liv-07 plt-01 bed-06 liv-06',3,1,'sofa_small bed_single'),
    c(1,'尖角退散','loft','x','liv-08 liv-01 liv-06',2,1,'tv_stand'),
    c(1,'綠葉當軟墊','library','x','plt-06 liv-08 liv-05 plt-01',3,1,'desk'),
    c(0,'後有靠前有景','opposite','','liv-05 liv-01 liv-06 liv-02 plt-02',4,0,'bed_double','liv-05'),
    c(0,'鏡子搬家記','twin','y','liv-03 ent-05 bed-04 liv-01 bed-02',4,1,'sofa_small tv_stand','liv-03 bed-04'),
    c(0,'客廳大風吹','corridor','x','liv-04 liv-06 liv-08 liv-01 liv-07 ent-01',5,0,'armchair stove sink bed_single','liv-04'),
    c(0,'坐得住的家','scholar','y','liv-03 liv-04 liv-05 liv-06 liv-07 plt-06 liv-01 plt-01',6,1,'desk','liv-04'),
  ],
  // 四　灶火分寸
  [
    c(1,'灶後有牆','galley','','kit-03a kit-01 kit-08',2,1,'prep sofa_small tv_stand'),
    c(1,'吊櫃別壓灶','galley','x','kit-04 kit-03a kit-01',2,1,'sofa_small prep'),
    c(1,'灶前照不得','open','','kit-05 kit-04 kit-10 kit-07',3,1,'sink sofa_small tv_stand'),
    c(1,'廚房換淺色','dining','','kit-09 kit-01 kit-05 din-01',3,0,'prep sofa_small dining_table'),
    c(1,'夕陽別曬鍋','terrace','','kit-03b kit-03a kit-07 bed-01',3,1,'sink sofa_small bed_single'),
    c(1,'廚廁不相望','facing','x','kit-02 ent-07 kit-01 kit-04 ent-06',4,0,'sofa_small basin'),
    c(0,'小廚大事','dining','y','kit-01 kit-04 kit-07 kit-03a kit-08 liv-02',4,1,'prep fridge sofa_small','kit-01'),
    c(0,'老灶新家','courtyard','x','kit-03b kit-10 kit-05 kit-09 liv-01 bed-01',4,0,'sink sofa bed_double','kit-10'),
    c(0,'飯香留得住','crossing','','kit-02 kit-04 kit-05 kit-07 kit-01 ent-01 bed-04',5,1,'sofa_small prep','kit-04'),
    c(0,'灶王爺點頭','crossing','x','kit-01 kit-02 kit-03a kit-04 kit-05 kit-09 kit-10 liv-01',6,1,'','kit-01'),
  ],
  // 五　一夜好眠
  [
    c(1,'枕邊太吵','ensuite','','bed-03 bed-02 ent-07',2,1,'toilet basin wardrobe sofa_small'),
    c(1,'廁門別看床','ensuite','x','bed-07 bed-03 bed-01',2,1,'toilet wardrobe sofa_small'),
    c(1,'妝台淨頭頂','twin','','bed-08b bed-08a bed-02 bed-06',3,1,'sofa_small tv_stand'),
    c(1,'櫃門打得開','twin','x','bed-09a bed-08b bed-06 liv-07',3,0,'sofa_small bed_single'),
    c(1,'左高右低','opposite','x','bed-09b bed-02 bed-01 liv-01 ent-06',4,0,'sofa_small'),
    c(1,'睡前收起香花','ensuite','y','plt-04 bed-03 bed-07 bed-04 ent-05',4,1,'toilet sofa_small'),
    c(0,'兩個人的房間','family','','bed-01 bed-03 bed-09b bed-08b bed-05 kit-08',4,0,'sofa toilet','bed-03'),
    c(0,'小房間大衣櫃','terrace','x','bed-09a bed-09b bed-02 bed-01 kit-03a kit-07',4,1,'bed_single sink sofa_small','bed-01'),
    c(0,'一覺到天亮','ensuite','xy','bed-02 bed-04 bed-06 bed-07 bed-08a plt-04 liv-03',5,1,'toilet sofa_small','bed-02'),
    c(0,'臥室總驗','ensuite','x','bed-01 bed-02 bed-03 bed-05 bed-08a bed-08b bed-09a ent-07',6,0,'sofa toilet basin','bed-05'),
  ],
  // 六　乾濕分明
  [
    c(1,'衛浴讓中宮','core','','bth-01 liv-01 liv-02',2,1,'basin tv_stand'),
    c(1,'馬桶靠邊站','ensuite','','bth-03 bed-07 ent-06',2,1,'basin bed_single wardrobe sofa_small'),
    c(1,'濕區不靠灶','galley','','bth-04 bth-03 kit-01 kit-10',3,0,'toilet sofa_small'),
    c(1,'浴室門前空','library','','bth-05 bth-03 ent-04 bth-01',3,0,'storage_box desk sofa_small'),
    c(1,'洗手台轉個身','crossing','y','bth-06 bth-05 kit-02 kit-08 bth-01',4,1,'shoe_cabinet'),
    c(0,'一牆之隔','trio','','bth-04 kit-03a bed-03 ent-07 kit-01 bed-07',4,0,'bathtub sofa_small','bth-04'),
    c(0,'浴室不迷路','library','y','bth-05 bth-06 ent-02 bth-03 liv-02 bth-01',4,1,'storage_box bookshelf sofa','ent-02'),
    c(0,'三扇門的難題','facing','y','kit-02 ent-07 bth-05 bth-06 liv-01 kit-07',4,0,'stove sink','kit-02'),
    c(0,'水氣出得去','core','x','bth-01 bth-05 bth-06 plt-02 liv-02 plt-01 ent-06',5,1,'bathtub bookshelf','bth-01'),
    c(0,'乾濕總驗','corridor','y','bth-02 bth-03 bth-04 bth-05 bed-01 kit-01 kit-04 bed-09b',6,0,'wardrobe sofa_small','bth-04'),
  ],
  // 七　伏案有靠
  [
    c(2,'背門不專心','scholar','','stu-01 stu-04 liv-01',2,1,'bookshelf tv_stand floor_lamp'),
    c(1,'抬頭就是門','scholar','x','stu-02 stu-01 stu-04 liv-01',4,0,'bookshelf sofa_small tv_stand'),
    c(1,'窗外太好看','library','','stu-03 stu-02 stu-04 liv-06',3,1,'bookshelf sofa_small coffee_table'),
    c(1,'隔壁在沖水','library','x','stu-05 stu-03 stu-01 bth-06 stu-02',4,1,'toilet basin sofa_small piano'),
    c(1,'樑不壓才子','scholar','y','stu-06 stu-04 stu-05 plt-01 stu-03',4,1,'toilet bookshelf sofa_small'),
    c(0,'書香滿牆','library','xy','stu-01 stu-04 liv-05 stu-03 bth-05 stu-06',4,0,'sofa','stu-01'),
    c(0,'在家上班','scholar','xy','stu-02 stu-05 ent-07 liv-06 plt-02 liv-07',4,1,'sofa tv_stand','stu-05'),
    c(0,'姊弟共用','family','','stu-01 stu-03 stu-04 bed-01 liv-01 bed-05 kit-08',5,0,'stove sink toilet bed_double floor_lamp','stu-01'),
    c(0,'狀元及第','mansion','x','stu-01 stu-02 stu-04 plt-06 kit-10 bed-02 bed-07',5,1,'sofa_small sink','stu-01'),
    c(0,'書房總驗','family','x','stu-01 stu-02 stu-03 stu-04 stu-05 stu-06 plt-03 liv-01 bed-03',6,1,'toilet bookshelf','stu-06'),
  ],
  // 八　同桌吃飯
  [
    c(1,'飯桌別見廁','dining','','din-02 din-01 din-03 bth-01',3,1,'toilet basin sofa_small'),
    c(1,'燈要圓圓的','loft','','din-05b din-01 liv-01 din-03',3,0,'tv_stand'),
    c(1,'角尖不上桌','loft','y','din-05a din-05b plt-06 liv-02 din-03',4,0,'sofa'),
    c(1,'灶邊那支角','dining','x','kit-06a kit-01 din-02 kit-03a bth-03',4,0,'toilet sofa_small dining_table'),
    c(1,'刀不見客','open','','kit-06b kit-06a kit-10 ent-06 kit-07',4,1,'prep'),
    c(1,'香草離火遠','terrace','','plt-05 kit-06b kit-01 kit-04 kit-08 bed-03',4,1,'prep sofa_small bed_single'),
    c(1,'神明先開飯','loft','xy','din-04 din-05b din-03 din-01 liv-02 liv-01',4,1,'sofa'),
    c(0,'圍爐','courtyard','','din-05a din-05b din-01 kit-06b kit-10 plt-05 bed-03',5,0,'sink sofa bed_double','din-05b'),
    c(0,'深夜食堂','dining','y','kit-06a kit-06b din-02 din-05b kit-03a kit-09 ent-07',5,1,'sink toilet sofa_small','kit-06a'),
    c(0,'餐廚總驗','trio','xy','din-02 din-04 din-05a din-05b kit-06b plt-05 kit-01 kit-10 bed-07',6,1,'bed_single sofa_small','din-02'),
  ],
  // 九　水與神明
  [
    c(1,'魚缸不當靠背','loft','','dec-01 liv-01 plt-01 liv-07',3,1,'tv_stand coffee_table'),
    c(1,'魚不看火','galley','','dec-02 dec-01 kit-01 bth-01',3,0,'sofa_small prep'),
    c(1,'神龕下無水','open','x','dec-03 dec-01 dec-02 bth-03 ent-06',4,1,'sink prep'),
    c(1,'魚與電視','loft','x','dec-04 dec-03 liv-01 liv-07 dec-01',4,0,'sofa'),
    c(1,'供桌靠實牆','corridor','','dec-05 din-04 liv-02 din-02 din-03 kit-08',4,1,'sofa dining_table stove sink bed_single'),
    c(0,'安神位','courtyard','y','dec-05 dec-03 din-04 ent-05 plt-03 kit-05',4,0,'sofa dining_table stove bed_single','dec-03'),
    c(0,'水往哪裡流','galley','x','dec-01 dec-02 dec-04 plt-01 bth-04 liv-07 plt-05',5,0,'sofa_small','dec-01'),
    c(0,'香火與茶香','library','y','dec-05 dec-01 liv-06 stu-01 plt-02 ent-02 stu-06',5,1,'desk toilet','liv-06'),
    c(0,'魚躍龍門','mansion','y','dec-02 dec-03 dec-05 stu-04 bed-01 plt-01 liv-01 stu-05',6,1,'sink','stu-04'),
    c(0,'神水總驗','family','y','dec-01 dec-02 dec-03 dec-04 dec-05 liv-07 liv-01 ent-01 bed-06',6,0,'stove sink bed_double toilet','dec-03'),
  ],
  // 十　全宅出師
  [
    c(0,'小葉又來了','studio','x','liv-01 plt-01 ent-01 liv-06 liv-07',4,0,'','liv-06'),
    c(0,'老屋翻新','suite','x','bed-05 bed-01 bed-08a kit-01 kit-10 liv-01 plt-06',5,1,'tv_stand wardrobe','bed-08a'),
    c(0,'寶寶來過夜','corridor','xy','bth-02 bed-01 bed-09b kit-01 liv-08 bth-05 liv-01',5,1,'toilet','bth-02'),
    c(0,'一人一貓','open','x','bed-02 bed-08b kit-04 liv-06 plt-04 kit-01 ent-01',5,1,'sofa_small tv_stand cat_tree','liv-06'),
    c(0,'民宿開張','trio','','bed-01 bth-03 bth-05 din-02 ent-07 liv-01 kit-10 ent-04',6,0,'bed_double sofa_small','din-02'),
    c(0,'退休好日子','ensuite','y','liv-02 bed-03 bed-07 bed-09a liv-05 bth-03 plt-01',6,0,'washing_machine','bed-03'),
    c(0,'書香食堂','mansion','xy','stu-01 stu-04 kit-04 kit-06a din-04 bed-02 liv-01 bed-05',6,1,'','kit-06a'),
    c(0,'大宅小事','family','xy','kit-01 kit-07 bed-08a stu-03 dec-04 liv-03 bth-06',7,0,'bed_double sofa_small piano','liv-03'),
    c(0,'師父的家','mansion','','liv-01 liv-04 dec-05 kit-03a kit-10 bed-01 bed-09b stu-04 plt-01',7,1,'','liv-04'),
    c(0,'出師','crossing','','ent-01 liv-05 liv-06 plt-01 kit-01 kit-04 bed-01 bed-02 bed-04',7,2,'wardrobe tv_stand toilet','ent-01'),
  ],
]

/** Homes the makers pinned on the community board as examples, so it is not empty without the Workshop. */
export const samples: Commission[] = [
  c(0,'鋼琴搬來了','scholar','y','liv-01 liv-02 plt-01 stu-01',3,1,'piano tv_stand','liv-01'),
  c(0,'貓說了算','loft','xy','ent-01 liv-01 plt-01 din-01',3,1,'cat_tree tv_stand coffee_table','ent-01'),
  c(0,'夜貓子的房間','twin','y','bed-04 bed-05 bed-08a liv-01',3,1,'floor_mirror wardrobe tv_stand','bed-04'),
  c(0,'小廚房大野心','open','x','kit-08 kit-10 kit-01 kit-07 liv-01',4,1,'tv_stand','kit-08'),
  c(0,'鞋子比人多','foyer','y','ent-04 ent-03 ent-05 ent-02 liv-01',4,1,'tv_stand','ent-04'),
  c(0,'一個人的豪宅','courtyard','y','ent-01 kit-01 kit-04 bed-01 bed-02 liv-05',5,1,'wardrobe tv_stand','ent-01'),
]
