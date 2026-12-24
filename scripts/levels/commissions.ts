import type { PlanId } from '../../src/data/plans'

/**
 * The hundred home commissions, ten to a chapter. The first rules of a row are new to the player; the rest review.
 * `extra` is furniture beyond what the rules need. `faults` is how many rules start out broken.
 */
export type Commission = {
  title: string; client: string; text: string
  plan: PlanId; flip?: 'x' | 'y' | 'xy'; rules: string; extra?: string; faults: number; loose?: number; fresh: number
}
const c = (fresh: number, title: string, client: string, text: string, plan: PlanId, flip: Commission['flip'] | '', rules: string, faults: number, loose = 0, extra = ''): Commission =>
  ({ fresh, title, client, text, plan, ...flip ? { flip } : {}, rules, faults, loose, extra })

export const chapters: Commission[][] = [
  // 一　初入師門
  [
    c(2,'一室好風水','剛搬家的小葉','房子小小一間，沙發擺在正中央，|坐著總覺得背後涼涼的。','studio','','liv-01 plt-01',1,1,'tv_stand coffee_table'),
    c(0,'廚居有序','愛下廚的阿梅','廚房我自己整理過了，|臥室卻怎麼躺都不安穩。','suite','','bed-05 kit-01 kit-10 bed-01 liv-01 plt-01 bed-02 bed-08a kit-07',4),
    c(1,'樑下留白','木工老陳','房子是我自己蓋的，樑也是我上的。|吃飯抬頭就是它，越吃越快。','loft','','din-01 liv-01 plt-01',2,1,'tv_stand'),
    c(2,'玄關藏風','怕冷的秀琴','大門一開，風直接從窗戶跑掉，|門口的紙箱還老是絆到腳。','loft','x','ent-01 ent-02 liv-01 plt-01',2,1,'tv_stand coffee_table'),
    c(2,'明鏡安放','愛漂亮的小莉','新買的立鏡好大一面，|半夜起床常被自己嚇到。','twin','','bed-04 ent-05 bed-08a liv-01',3,0,'floor_mirror floor_mirror wardrobe tv_stand'),
    c(1,'安床有靠','輪班的護理師','下班只想好好睡一覺，|床頭吹風、床尾對電視，翻來翻去。','twin','x','bed-06 bed-02 bed-01 bed-05',3,1,'sofa_small wardrobe'),
    c(1,'廊道轉彎','三代同堂的阿公','走廊上兩扇門面對面，|孫子跟媳婦天天撞在一起。','corridor','','bth-02 bed-01 liv-01 kit-01',3,0,'basin'),
    c(1,'灶前留步','開麵攤的老闆','收攤回家還要煮，|灶台擺在屋子正中，誰都來撞一下。','open','','kit-08 kit-10 kit-01 kit-07 liv-01',3,1,'tv_stand'),
    c(2,'客廳聚氣','愛請客的老周','朋友一進門就看到我躺在沙發上，|對面空蕩蕩，聊著聊著就散了。','scholar','','liv-02 liv-05 liv-01 plt-01 ent-01',3,1,'coffee_table'),
    c(0,'小宅納福','新婚的小倆口','第一個家，什麼都想放好。|師父說這間交給你驗收。','ensuite','','bed-01 bed-02 bed-04 bed-05 bed-06 liv-01 liv-02 plt-01 ent-01',5,1,'wardrobe'),
  ],
  // 二　進門見喜
  [
    c(1,'屏風半掩','退休的方老師','想在門口擺一座屏風，|三款都搬來了，不曉得留哪一座。','loft','','ent-03 ent-01 liv-01',2,0,'tv_stand'),
    c(1,'鞋不擋路','養了三個小孩','鞋子越堆越高，櫃子頂到天花板，|一進門就被它瞪著。','foyer','','ent-04 ent-03 ent-02',2,0,'sofa_small tv_stand coffee_table'),
    c(1,'綠葉迎人','種花的阿嬤','門口那盆仙人掌我養了十年，|可是客人都繞著它走。','foyer','x','plt-03 ent-04 liv-01 plt-01',3,1,'tv_stand'),
    c(2,'開門不見廁','在家接案的小安','送貨的一按門鈴，|就跟我家馬桶打了照面。','galley','x','ent-07 ent-06 ent-02 liv-01',3,0,'basin stove sink'),
    c(1,'大葉退兩步','攝影師阿凱','龜背芋長得比我還快，|現在要側身才能走到沙發。','scholar','x','plt-02 liv-01 liv-02 plt-01',3,1,'desk tv_stand'),
    c(1,'兩窗錯身','夏天省電的林媽','兩扇窗對開很涼快，|可是桌上的報紙每天都在飛。','loft','y','din-03 ent-01 din-01 plt-03',3,1,'sofa'),
    c(0,'玄關三件事','剛退伍的阿德','屏風、鞋櫃、立鏡都是朋友送的，|全擠在門口，進退兩難。','foyer','','ent-03 ent-04 ent-05 liv-01 ent-02',4,0,'tv_stand'),
    c(0,'轉角有禮','教茶道的老師','學生脫鞋、入座，都要從容。|門口現在一點也不從容。','library','','ent-04 plt-03 ent-02 plt-02 liv-01',4,1,'desk coffee_table basin'),
    c(0,'風走小路','剛換新窗的王先生','師傅把窗戶裝在大門正對面，|冷氣開整天，還是留不住。','courtyard','','ent-01 din-03 ent-02 liv-02 kit-10 bed-01',4,1,'sink wardrobe'),
    c(0,'迎賓考題','要辦滿月酒的一家','下禮拜親友都要來，|從大門到沙發，每一步都想順順的。','trio','','ent-03 ent-04 plt-03 ent-07 ent-06 liv-01 plt-02 ent-02',5,1,'bed_single stove'),
  ],
  // 三　客廳坐定
  [
    c(1,'背後的眼睛','常熬夜的編輯','沙發後面掛著一面鏡子，|總覺得有人在看我改稿。','loft','','liv-03 liv-01',2,1,'tv_stand coffee_table'),
    c(1,'頭頂那束光','愛看書的阿芬','裝潢師傅把射燈對準沙發，|看半小時書，頭就發燙。','scholar','','liv-04 liv-01 liv-03',2,1,'desk tv_stand coffee_table'),
    c(1,'茶几退一步','膝蓋不好的伯伯','茶几貼著沙發，|每次起身都先撞一下膝蓋。','galley','','liv-06 liv-02 liv-01',2,1,'tv_stand stove sink'),
    c(1,'財位要安靜','開小店的阿貴','聽說那個角落是財位，|我就把電視放過去，結果越看越窮。','twin','','liv-07 plt-01 bed-06 liv-06',3,1,'sofa_small bed_single'),
    c(1,'尖角退散','帶新生兒的爸媽','客廳有支柱子突出來，尖尖的，|剛好對著我們抱小孩的位子。','loft','x','liv-08 liv-01 liv-06',2,1,'tv_stand'),
    c(1,'綠葉當軟墊','懶得裝潢的小胡','柱子敲不掉，也不想花大錢，|有沒有便宜又好看的辦法？','library','x','plt-06 liv-08 liv-05 plt-01',3,1,'desk'),
    c(0,'後有靠前有景','下棋的兩兄弟','一人要靠山，一人要看景，|為了沙發怎麼擺，吵了三天。','opposite','','liv-05 liv-01 liv-06 liv-02 plt-02',4,0,'bed_double'),
    c(0,'鏡子搬家記','跳舞的小婷','練舞要用鏡子，|但它照到門、照到沙發，也照到床。','twin','y','liv-03 ent-05 bed-04 liv-01 bed-02',4,0,'sofa_small tv_stand'),
    c(0,'客廳大風吹','四代同堂的一家','每個人都有自己的椅子，|燈和茶几也各有各的意見。','corridor','x','liv-04 liv-06 liv-08 liv-01 liv-07 ent-01',5,0,'armchair stove sink bed_single'),
    c(0,'坐得住的家','師父的老朋友','我這客廳誰都坐不久，|你師父說，讓你來試試看。','scholar','y','liv-03 liv-04 liv-05 liv-06 liv-07 plt-06 liv-01 plt-01',6,1,'desk'),
  ],
  // 四　灶火分寸
  [
    c(1,'灶後有牆','租屋的大學生','爐子後面就是窗，|風一來火就歪，泡麵都煮不熟。','galley','','kit-03a kit-01',2,1,'prep sofa_small tv_stand'),
    c(1,'吊櫃別壓灶','省空間的小倩','吊櫃裝在爐灶正上方，|拿碗的時候，手都會被燙到。','galley','x','kit-04 kit-03a kit-01',2,1,'sofa_small prep'),
    c(1,'灶前照不得','健身教練阿豪','廚房裝了一面鏡子練姿勢，|炒個菜好像有兩團火。','open','','kit-05 kit-04 kit-10',2,1,'sink sofa_small tv_stand'),
    c(1,'廚房換淺色','迷上紅色的蘇小姐','紅黑櫥櫃多好看啊，|只是先生一進廚房就想吵架。','dining','','kit-09 kit-01 kit-05',2,0,'prep sofa_small dining_table'),
    c(1,'夕陽別曬鍋','西晒套房的房客','下午四點，太陽直直照進爐灶，|還沒開火，鍋子就熱了。','terrace','','kit-03b kit-03a kit-07',2,1,'sink sofa_small bed_single'),
    c(1,'廚廁不相望','合租的三個室友','廚房門一開就是廁所門，|誰先出來，誰先尷尬。','facing','x','kit-02 ent-07 kit-01 kit-04',3,0,'sofa_small basin'),
    c(0,'小廚大事','做便當的媽媽','每天五個便當，|水槽、爐灶、冰箱之間跑來跑去。','dining','y','kit-01 kit-04 kit-07 kit-03a kit-08',4,1,'prep fridge sofa_small'),
    c(0,'老灶新家','懷念柴火的阿伯','我的灶搬了三次家，|每次都有人說位置不對。','courtyard','x','kit-03b kit-10 kit-05 kit-09 liv-01',4,0,'sink sofa bed_double'),
    c(0,'飯香留得住','試菜的廚師','這間要拿來試新菜，|火候差一點，味道就差很多。','crossing','','kit-02 kit-04 kit-05 kit-07 kit-01 ent-01',5,1,'sofa_small prep'),
    c(0,'灶王爺點頭','準備過年的一家','年夜飯要開十道菜，|請先讓灶王爺滿意。','crossing','x','kit-01 kit-02 kit-03a kit-04 kit-05 kit-09 kit-10 liv-01',6,1),
  ],
  // 五　一夜好眠
  [
    c(1,'枕邊太吵','淺眠的小雯','床頭牆後面就是浴室，|半夜水管一響，我就醒了。','ensuite','','bed-03 bed-02',2,1,'toilet basin wardrobe sofa_small'),
    c(1,'廁門別看床','剛改套房的房東','隔了間浴室進去，|房客住兩個月就喊睡不好。','ensuite','x','bed-07 bed-03 bed-01',2,1,'toilet wardrobe sofa_small'),
    c(1,'妝台淨頭頂','準備出嫁的姊姊','化妝的時候，冷氣一直吹頭頂，|眉毛怎麼畫都歪一邊。','twin','','bed-08b bed-08a bed-02',2,1,'sofa_small tv_stand'),
    c(1,'櫃門打得開','衣服很多的小曼','衣櫃前面堆滿箱子，|要拿一件外套，得先搬五分鐘。','twin','x','bed-09a bed-08b bed-06',3,0,'sofa_small bed_single'),
    c(1,'左高右低','練太極的師兄','師父教我左青龍、右白虎，|可是衣櫃站錯邊了。','opposite','x','bed-09b bed-02 bed-01',2,1,'sofa_small'),
    c(1,'睡前收起香花','開花店的老闆娘','賣剩的百合都放在床邊，|香是很香，早上起來頭好重。','ensuite','y','plt-04 bed-03 bed-07 bed-04',3,1,'toilet sofa_small'),
    c(0,'兩個人的房間','結婚二十年的夫妻','一個怕吵，一個怕冷，|床已經搬過八次了。','family','','bed-01 bed-03 bed-09b bed-08b bed-05',4,0,'sofa toilet'),
    c(0,'小房間大衣櫃','剛上小學的弟弟','我有自己的房間了！|可是門打開只看得到衣櫃。','terrace','x','bed-09a bed-09b bed-02 bed-01 kit-03a',4,1,'bed_single sink sofa_small'),
    c(0,'一覺到天亮','失眠的司機大哥','開夜車的人白天要睡覺，|光、風、聲音，一樣都不能多。','ensuite','xy','bed-02 bed-04 bed-06 bed-07 bed-08a plt-04',5,1,'toilet sofa_small'),
    c(0,'臥室總驗','師母','老頭子說這房間沒問題，|我不信，你來看看。','mansion','','bed-01 bed-02 bed-03 bed-05 bed-08a bed-08b bed-09a bed-09b',6,0,'sofa stove toilet'),
  ],
  // 六　乾濕分明
  [
    c(1,'衛浴讓中宮','買到怪格局的小夫妻','浴室蓋在屋子正中央，|馬桶就像坐在寶座上。','core','','bth-01 liv-01',2,1,'basin tv_stand'),
    c(1,'馬桶靠邊站','不好意思的阿賢','浴室門忘了關，|整條走道都看得到。','ensuite','','bth-03 bed-07',2,1,'basin bed_single wardrobe sofa_small'),
    c(1,'濕區不靠灶','潮濕公寓的屋主','淋浴間隔壁就是爐灶，|牆壁一年要刷三次。','galley','','bth-04 bth-03 kit-01',2,0,'toilet sofa_small'),
    c(1,'浴室門前空','東西捨不得丟的姑姑','鞋櫃、紙箱全堆在浴室門口，|晚上起來都用跳的。','library','','bth-05 bth-03 ent-04',3,0,'storage_box desk sofa_small'),
    c(1,'洗手台轉個身','雙薪家庭的早晨','兩個人搶一個洗手台，|前面還塞不下一個人。','crossing','y','bth-06 bth-05 kit-02',2,1,'shoe_cabinet'),
    c(0,'一牆之隔','愛泡澡的爺爺','我泡澡，老伴煮湯，|中間那道牆又濕又熱。','trio','','bth-04 kit-03a bed-03 ent-07 kit-01',4,0,'bathtub sofa_small'),
    c(0,'浴室不迷路','帶爸媽同住的女兒','爸爸眼睛不好，|去浴室的路要乾乾淨淨。','library','y','bth-05 bth-06 ent-02 bth-03 liv-02',4,1,'storage_box wardrobe sofa'),
    c(0,'三扇門的難題','隔成三間的老屋','三扇門排成一排，|開錯一扇就要說抱歉。','facing','y','kit-02 ent-07 bth-05 bth-06 liv-01',4,0,'stove sink'),
    c(0,'水氣出得去','整修中的民宿','客人都說浴室很漂亮，|就是走到哪裡都濕濕的。','core','x','bth-01 bth-05 bth-06 plt-02 liv-02 plt-01',5,1,'bathtub wardrobe'),
    c(0,'乾濕總驗','水電行老闆','管線我來接，位置你來定。|定錯了，牆可是要重打。','corridor','y','bth-02 bth-03 bth-04 bth-05 bed-01 kit-01 kit-04',6,0,'wardrobe sofa_small'),
  ],
  // 七　伏案有靠
  [
    c(2,'背門不專心','準備國考的阿哲','書桌背對著門，|每次有人經過，我就回頭一次。','scholar','','stu-01 stu-04 liv-01',2,1,'bookshelf tv_stand floor_lamp'),
    c(1,'抬頭就是門','常分心的小說家','一抬頭就看見門口，|故事寫到一半都跑出去了。','scholar','x','stu-02 stu-01 stu-04',2,0,'bookshelf sofa_small tv_stand'),
    c(1,'窗外太好看','視訊上課的老師','書桌正對大窗，|學生說我永遠在看外面。','library','','stu-03 stu-02 stu-04',2,1,'bookshelf sofa_small coffee_table'),
    c(1,'隔壁在沖水','錄有聲書的阿寬','椅子後面就是浴室，|錄到感人的地方，總有人沖水。','library','x','stu-05 stu-03 stu-01',2,1,'toilet basin sofa_small piano'),
    c(1,'樑不壓才子','寫程式的小傑','頭頂一根大樑，|程式跑不動，都怪它。','scholar','y','stu-06 stu-04 stu-05 plt-01',3,1,'toilet bookshelf sofa_small'),
    c(0,'書香滿牆','收藏舊書的店長','書比人還高，|總得留個地方給人坐。','library','xy','stu-01 stu-04 liv-05 stu-03 bth-05',4,0,'sofa'),
    c(0,'在家上班','三個月沒出門的工程師','客廳、書桌、馬桶，|我一天的行程就這三站。','scholar','xy','stu-02 stu-05 ent-07 liv-06 plt-02',4,1,'sofa tv_stand'),
    c(0,'姊弟共用','國中雙胞胎','一個要靠牆，一個要靠窗，|結果誰也沒在念書。','family','','stu-01 stu-03 stu-04 bed-01 liv-01',4,0,'stove sink toilet bed_double floor_lamp'),
    c(0,'狀元及第','陪考的媽媽','再三個月就要大考，|書房你幫我看緊一點。','mansion','x','stu-01 stu-02 stu-04 plt-06 kit-10 bed-02',5,1,'sofa_small sink'),
    c(0,'書房總驗','師父的師兄','聽說師弟收了個徒弟，|書桌擺得好，我才認你。','family','x','stu-01 stu-02 stu-03 stu-04 stu-05 stu-06 plt-03 liv-01',6,1,'toilet bookshelf'),
  ],
  // 八　同桌吃飯
  [
    c(1,'飯桌別見廁','每天一起吃晚飯的一家','坐在我那個位子，|一抬頭就是廁所門。','dining','','din-02 din-01',2,1,'toilet basin sofa_small'),
    c(1,'燈要圓圓的','愛燭光的情侶','吊燈長得像一排蠟燭，|婆婆來吃飯，都不敢抬頭。','loft','','din-05b din-01 liv-01',2,0,'tv_stand'),
    c(1,'角尖不上桌','孩子剛學走的家庭','柱子的尖角對著餐桌，|誰坐那邊誰就吃不下。','loft','y','din-05a din-05b plt-06',3,0,'sofa'),
    c(1,'灶邊那支角','接手老屋的阿惠','廚房多出一支怪柱子，|尖尖地指著我的爐灶。','dining','x','kit-06a kit-01 din-02',3,0,'toilet sofa_small dining_table'),
    c(1,'刀不見客','日本料理師傅','我的刀都很漂亮，|可是客人一進門就往後退。','open','','kit-06b kit-06a kit-10',2,1,'prep'),
    c(1,'香草離火遠','陽台農夫小米','盆栽放在爐灶旁邊最方便，|只是羅勒都變成乾燥香料。','terrace','','plt-05 kit-06b kit-01 kit-04',3,1,'prep sofa_small bed_single'),
    c(1,'神明先開飯','逢年過節拜拜的阿嬤','供桌跟餐桌靠在一起，|拜完直接坐下來，好像怪怪的。','loft','xy','din-04 din-05b din-03',3,1,'sofa'),
    c(0,'圍爐','從外地回來的兄弟','一年就圍這麼一次爐，|別讓柱子和吊燈掃了興。','courtyard','','din-05a din-05b din-01 kit-06b kit-10 plt-05',5,0,'sink sofa bed_double'),
    c(0,'深夜食堂','只開晚上的小館','座位不多，火很近，|每一格都要算準。','dining','y','kit-06a kit-06b din-02 din-05b kit-03a kit-09',5,1,'sink toilet sofa_small'),
    c(0,'餐廚總驗','吃遍全台的美食家','我不看菜單，先看灶。|再來看我坐在哪裡。','trio','xy','din-02 din-04 din-05a din-05b kit-06b plt-05 kit-01 kit-10',6,1,'bed_single sofa_small'),
  ],
  // 九　水與神明
  [
    c(1,'魚缸不當靠背','養錦鯉的先生','沙發後面放魚缸，很氣派，|但我每次都不敢往後靠。','loft','','dec-01 liv-01 plt-01',2,1,'tv_stand coffee_table'),
    c(1,'魚不看火','海產店二代','魚缸正對爐灶，|我覺得魚看起來很緊張。','galley','','dec-02 dec-01 kit-01',2,0,'sofa_small prep'),
    c(1,'神龕下無水','信仰虔誠的陳太太','神龕下面剛好有空位，|我就把魚缸塞進去了。','open','x','dec-03 dec-01 dec-02',2,1),
    c(1,'魚與電視','愛看球賽的爸爸','魚缸和電視擠在同一面牆，|水聲比轉播還大。','loft','x','dec-04 dec-03 liv-01 liv-07',3,1,'sofa'),
    c(1,'供桌靠實牆','搬新家的林家','供桌該放哪裡，|長輩說了三種答案。','corridor','','dec-05 din-04 liv-02',3,1,'sofa dining_table stove sink bed_single'),
    c(0,'安神位','守著老厝的叔公','祖先跟神明都要安好，|子孫才坐得安心。','courtyard','y','dec-05 dec-03 din-04 ent-05 plt-03',4,0,'sofa dining_table stove bed_single'),
    c(0,'水往哪裡流','投資失利的老闆','有人叫我養魚，有人叫我別養，|魚缸已經搬了五次。','galley','x','dec-01 dec-02 dec-04 plt-01 bth-04 liv-07',5,0,'sofa_small'),
    c(0,'香火與茶香','開茶行的阿伯','客人進門先聞茶，再聞香，|兩樣都不能亂。','library','y','dec-05 dec-01 liv-06 stu-01 plt-02 ent-02',5,1,'desk toilet'),
    c(0,'魚躍龍門','等放榜的一家','魚要活、神要靜、書要念，|全都擠在一間屋裡。','mansion','y','dec-02 dec-03 dec-05 stu-04 bed-01 plt-01 liv-01',5,1,'sink'),
    c(0,'神水總驗','廟口的香燭店老闆','神明不說話，魚也不說話，|就看你怎麼擺。','family','y','dec-01 dec-02 dec-03 dec-04 dec-05 liv-07 liv-01 ent-01',6,0,'stove sink bed_double toilet'),
  ],
  // 十　全宅出師
  [
    c(0,'重回小套房','還是那個小葉','我換了大一點的家具，|結果又回到從前那樣。','studio','x','liv-01 plt-01 ent-01 liv-06 liv-07',4,0),
    c(0,'老屋翻新','繼承祖厝的孫女','爺爺留下的房子，|我想住得像自己的家。','suite','x','bed-05 bed-01 bed-08a kit-01 kit-10 liv-01 plt-06',5,1,'tv_stand wardrobe'),
    c(0,'三代同屋簷','孫子滿月的張家','爺爺怕吵，奶奶怕暗，|寶寶什麼都怕。','corridor','xy','bth-02 bed-01 bed-09b kit-01 liv-08 bth-05 liv-01',5,1,'toilet'),
    c(0,'一人一貓','不婚的插畫家','貓睡哪裡，我就坐哪裡，|家具只好自己想辦法。','terrace','xy','bed-02 bed-08b kit-04 liv-06 plt-04 kit-01 ent-01',5,1,'sofa_small tv_stand cat_tree'),
    c(0,'民宿開張','返鄉的兩姊妹','下個月第一組客人就要來，|房間、浴室、早餐都要像樣。','trio','','bed-01 bth-03 bth-05 din-02 ent-07 liv-01 kit-10 ent-04',6,0,'bed_double sofa_small'),
    c(0,'退休好日子','當了一輩子警察的伯伯','坐要看得到門，睡要聽不到水，|其他的隨便你。','ensuite','y','liv-02 bed-03 bed-07 bed-09a liv-05 bth-03 plt-01',6,0,'washing_machine'),
    c(0,'書香食堂','白天教書晚上煮飯的夫妻','一張書桌，一口灶，|兩個人都不想讓。','mansion','xy','stu-01 stu-04 kit-04 kit-06a din-04 bed-02 liv-01 bed-05',6,1),
    c(0,'大宅小事','管家老何','老爺只說「哪裡怪怪的」，|我找了三天，找不出來。','family','xy','kit-01 kit-07 bed-08a stu-03 dec-04 liv-03 bth-06',7,0,'bed_double sofa_small piano'),
    c(0,'師父的家','師父','我自己家的風水，|從來沒人敢說話。你說說看。','mansion','','liv-01 liv-04 dec-05 kit-03a kit-10 bed-01 bed-09b stu-04 plt-01',7,1),
    c(0,'出師','你自己','師父把鑰匙交給你。|這一次，是你的家。','courtyard','','ent-01 liv-05 liv-06 plt-01 kit-01 kit-04 bed-01 bed-02 bed-04',7,2,'wardrobe tv_stand'),
  ],
]

/** Homes the makers pinned on the community board as examples, so it is not empty without the Workshop. */
export const samples: Commission[] = [
  c(0,'鋼琴搬來了','學琴的小雨','外婆把鋼琴送給我，|搬進來以後，哪裡都卡卡的。','scholar','y','liv-01 liv-02 plt-01 stu-01',3,1,'piano tv_stand'),
  c(0,'貓說了算','三隻貓的室友','貓跳台不能動，|剩下的你看著辦。','loft','xy','ent-01 liv-01 plt-01 din-01',3,1,'cat_tree tv_stand coffee_table'),
  c(0,'夜貓子的房間','凌晨才睡的編劇','半夜寫完稿回頭一看，|鏡子裡有個人，嚇死我。','twin','y','bed-04 bed-05 bed-08a liv-01',3,1,'floor_mirror wardrobe tv_stand'),
  c(0,'小廚房大野心','想開甜點店的室友','烤箱、流理台、冰箱，|每一樣都想站在正中間。','open','x','kit-08 kit-10 kit-01 kit-07 liv-01',4,1,'tv_stand'),
  c(0,'鞋子比人多','收藏球鞋的阿翔','我知道玄關很擠，|可是每一雙我都有在穿。','foyer','y','ent-04 ent-03 ent-05 ent-02 liv-01',4,1,'tv_stand'),
  c(0,'一個人的豪宅','中了發票的鄰居','房間太多，家具太少，|晚上起床會迷路。','courtyard','y','ent-01 kit-01 kit-04 bed-01 bed-02 liv-05',5,1,'wardrobe tv_stand'),
]
