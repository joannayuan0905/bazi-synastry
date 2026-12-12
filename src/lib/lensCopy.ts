/**
 * 關係視角文案（§3.4 句型模板＋三張五行文案表）。全部是常數或純字串模板，方便審稿與掃禁用詞。
 * 既有的 ELEMENT_FLAVOR、PUNISH_FLAVOR、DAY_MASTER_EXPLANATIONS、RULE_EXPLANATIONS、TEN_GOD_MEANING、FAVOR_GUIDE 直接引用，不複製。
 *
 * 寫法約定：模板參數一律是「角色」（主導方／受規範方、付出方／被照顧方、強方／弱方、給予方／接收方），
 * 不寫死 A／B，交換兩人後只會換人名。
 */
import type { PunishKind } from './relations'
import type { WuXing } from './rules'

export interface Line {
  answer: string
  tip: string | null
}

/** 兩人都偏旺：同質過載 */
export const ELEMENT_OVERLOAD: Record<WuXing, string> = {
  木: '兩人都旺木：點子和計畫一個接一個，容易開太多頭、收不了尾。',
  火: '兩人都旺火：情緒會一起燒起來，熱的時候很熱，吵起來也很快。',
  土: '兩人都旺土：都偏穩、偏固執，該做決定時容易一起拖。',
  金: '兩人都旺金：標準都很高、說話都直，誰也不肯先軟下來。',
  水: '兩人都旺水：想很多、變很快，計畫容易一改再改、落不了地。',
}

/** 兩人都偏弱：共同盲區（五行與十神對照用：結構性描述，不寫做法） */
export const ELEMENT_BLINDSPOT: Record<WuXing, string> = {
  木: '兩人都缺木：兩張命盤裡「起頭、定長期目標」的力量都偏少，這是共同的空白區。',
  火: '兩人都缺火：兩張命盤裡「表達、熱度」的力量都偏少，氣氛容易偏冷靜。',
  土: '兩人都缺土：兩張命盤裡「承接、收尾」的力量都偏少，落地的那一步比較弱。',
  金: '兩人都缺金：兩張命盤裡「決斷、訂規則」的力量都偏少，原則容易被情面帶過。',
  水: '兩人都缺水：兩張命盤裡「思考、溝通協調」的力量都偏少，訊息容易在兩人之間斷掉。',
}

/** 伴侶「長期相處建議」：兩人都偏旺時的日常做法（和 ELEMENT_OVERLOAD、FRICTION_OVERLOAD 不同句） */
export const PARTNER_OVERLOAD: Record<WuXing, string> = {
  木: '兩人都旺木：在家也是一個想法接一個，裝潢、旅行、存錢計畫同時開好幾個，先一起挑一件做完再開下一件。',
  火: '兩人都旺火：開心時一起嗨、煩躁時也一起炸，日常裡要有一個人負責先降溫。',
  土: '兩人都旺土：生活很穩，但搬家、換工作這類大事容易一起拖，先訂好做決定的日期。',
  金: '兩人都旺金：家務標準、花錢規矩各有一套，先一起把家裡的規則寫下來，比事後爭誰對省力。',
  水: '兩人都旺水：週末計畫常常一改再改，約好的事先寫進共同行事曆，改之前先問對方。',
}

/** 伴侶「長期相處建議」：兩人都偏弱時的日常做法（和 ELEMENT_BLINDSPOT、FRICTION_BLINDSPOT 不同句） */
export const PARTNER_BLINDSPOT: Record<WuXing, string> = {
  木: '兩人都缺木：日子容易過得很安穩卻沒有新目標，每年一起訂一個想完成的小計畫。',
  火: '兩人都缺火：感情不缺，但很少說出口，紀念日和小驚喜要刻意安排。',
  土: '兩人都缺土：繳費、補貨、家務收尾容易一起忘，固定一個晚上一起對一次家裡的待辦。',
  金: '兩人都缺金：兩人都不好意思拒絕別人，家裡的錢和時間容易被借走，先約好彼此的底線。',
  水: '兩人都缺水：在意的事常常沒講就以為對方懂，重要的事睡前多聊五分鐘。',
}

/** 兩人命盤相同（同頻型）：不寫誰補誰、誰耗誰，改寫旺弱同步 */
export const MIRROR = {
  partner: (): Line => ({ answer: '兩人命盤相同，旺弱同步、節奏一致：想法和步調很容易對上，優勢會一起放大，弱點也會一起放大。', tip: '一個人低潮時，另一個人先穩住，不要一起往下掉。' }),
  partnerJi: (el: WuXing, habit: string): Line => ({ answer: `兩人旺弱同步，累也會一起累：都偏旺的${el}一起過頭時，${habit}的那一面會加倍，誰也拉不住誰。`, tip: '察覺兩人都繃緊了，就一起暫停、各自休息一下。' }),
  coworker: (): Line => ({ answer: '兩人命盤相同，旺弱同步、做事節奏一致：擅長的事一樣，卡關的地方也一樣，各自負責一塊再交換檢查最順。', tip: '開工前寫下各自負責的範圍。' }),
  coworkerJi: (el: WuXing): Line => ({ answer: `兩人節奏一致，壓力也同步：都偏旺的${el}讓兩人同時卡在同一種做法，沒有人踩煞車。`, tip: '重要決定前找第三人看一眼。' }),
  business: (): Line => ({ answer: '兩人命盤相同，旺弱同步：擅長和不擅長的都一樣，開創或守成會一起偏向同一邊，缺的那一角要找外部的人補。', tip: '先列出兩人都不擅長的工作，找外部的人負責。' }),
  businessJi: (el: WuXing): Line => ({ answer: `兩人旺弱同步，財務風險也同步：都偏旺的${el}讓兩人花錢、冒險的習慣一樣，順的時候一起放大，壓力來時也一起放大。`, tip: '單筆大額支出先停一天再決定。' }),
  kin: (): Line => ({ answer: '兩人命盤相同，旺弱同步、節奏一致：很懂對方的脾氣，情緒也容易一起起伏。', tip: '一個人心情差時，另一個人先別跟著急。' }),
}

/** 工作分工時的五行角色 */
export const ELEMENT_WORK_ROLE: Record<WuXing, string> = {
  木: '規劃新案與推進',
  火: '簡報與對外',
  土: '流程與落地',
  金: '審核與品質把關',
  水: '研究與溝通協調',
}

/** 某五行很旺的人的日常習慣（忌神句用） */
export const ELEMENT_HABIT: Record<WuXing, string> = {
  木: '「想到就推進、一直往前衝」',
  火: '「熱烈、直接、說做就做」',
  土: '「穩、慢、什麼都扛下來」',
  金: '「高標準、講原則、一板一眼」',
  水: '「想很多、變很快、隨時調整」',
}

/** 生意合夥：共同盲區要補的外援 */
export const BUSINESS_LACK_HELP: Record<WuXing, string> = {
  金: '外聘會計／法務，把規則和合約寫清楚',
  土: '外聘會計／法務，把流程和帳目顧好',
  水: '找外部顧問或人脈，補研究與對外協調',
  木: '找人負責新業務開發',
  火: '找人負責行銷與對外曝光',
}

/** 三種相刑的白話（視角用，比 PUNISH_FLAVOR 更短） */
export const PUNISH_SHORT: Record<PunishKind, string> = {
  無恩之刑: '「功勞沒被看見」的委屈',
  恃勢之刑: '「誰說了算」的拉鋸',
  無禮之刑: '「太熟了少了分寸」的摩擦',
  自刑: '「在同一點上各自糾結」的內耗',
}

export const LENS_DEFAULT_ADVICE = '固定留一段兩人好好聊天的時間，把彼此在意的小事說開。'

/* ───────────── 伴侶 partner ───────────── */

export const PARTNER = {
  warmth: {
    spouseCombo: (): Line => ({ answer: `生活習慣很有默契，很多事不用講對方就配合了。`, tip: '默契之外，每兩週把累積的小事說開一次。' }),
    generate: (giver: string, receiver: string): Line => ({ answer: `${giver}是比較會照顧、表達的那一方；${receiver}在${giver}身邊特別有安全感。`, tip: `${receiver}記得回饋，別讓${giver}一直單向付出。` }),
    zhengCai: (ctrl: string, ruled: string): Line => ({ answer: `${ctrl}把${ruled}當成想長期經營的人，${ruled}也願意守承諾。溫度穩定、偏務實。`, tip: '生活安排之外，固定排約會，不只談家務。' }),
    pianCai: (ctrl: string, ruled: string): Line => ({ answer: `吸引力強，但溫度忽冷忽熱：${ctrl}覺得${ruled}很新鮮，${ruled}卻常覺得被牽著走。`, tip: '重要的約定講到具體日期。' }),
    biJian: (): Line => ({ answer: '像好朋友式的感情，平等自在，但浪漫要刻意安排。', tip: '每月一次「不是日常」的約會。' }),
    jieCai: (): Line => ({ answer: '熱的時候很熱，冷戰也來得快，兩人都在意公平。', tip: '吵完 24 小時內要有人先開口。' }),
    yongBoost: (giver: string, receiver: string, el: WuXing, alsoStrong: boolean): Line => ({
      answer: `${giver}很旺的${el}剛好是${receiver}最需要的能量${alsoStrong ? `（${receiver}自己的${el}也不少，但整體底氣偏弱，還是需要這股力量撐著）` : ''}：${receiver}待在${giver}身邊比較容易回穩。`,
      tip: null,
    }),
  },
  conflict: {
    spouseClash: (): Line => ({ answer: `最容易吵的是生活步調——作息、做決定的快慢。`, tip: '重要安排提早三天講。' }),
    spousePunish: (kind: PunishKind): Line => ({ answer: `生活裡容易變成${PUNISH_SHORT[kind]}。`, tip: '約好輪流主導，這次你決定、下次我決定。' }),
    spouseHarm: (): Line => ({ answer: `不是大吵，是「你怎麼沒想到我」的小委屈慢慢累積。`, tip: '有委屈當天講，不讓對方猜。' }),
    stemClash: (): Line => ({ answer: `出發點常常相反，吵架時各講各的。`, tip: '先確認兩人要的結果一樣，再談做法。' }),
    ji: (giver: string, receiver: string, el: WuXing, flavor: string): Line => ({ answer: `${giver}很旺的${el}，正好是${receiver}最容易被耗到的地方：${giver}習慣的${flavor}，${receiver}久了可能覺得累。`, tip: `${receiver}把自己需要的恢復方式說清楚。` }),
    shangGuan: (advisor: string, other: string, advice: string): Line => ({ answer: `${advisor}一給建議，${other}聽起來像挑剔。`, tip: advice }),
    qiSha: (pressed: string, advice: string): Line => ({ answer: `${pressed}一覺得被管就會防衛。`, tip: advice }),
    jieCai: (advice: string): Line => ({ answer: '錢和主導權最容易計較。', tip: advice }),
    none: (): Line => ({ answer: '日常相處沒有明顯的硬碰硬，小摩擦多半來自生活習慣不同。', tip: null }),
  },
  yield: {
    gap: (strong: string, weak: string, low: boolean): Line => ({
      answer: `${strong}主見比較強，建議由${strong}先退一步：${strong}讓一步${weak}會很有感，反過來要${weak}硬撐只會更累。${low ? '（時辰不明，僅供參考）' : ''}`,
      tip: `${strong}先說「我懂你的考量」再講自己的。`,
    }),
    control: (ctrl: string, ruled: string): Line => ({ answer: `${ctrl}習慣主導安排、${ruled}多半配合；起衝突時由${ctrl}先放手，效果最好。`, tip: `${ctrl}多問一句「你想怎麼做？」` }),
    generate: (giver: string, receiver: string): Line => ({ answer: `平常是${giver}在讓。吵架時換${receiver}先回應，別讓${giver}一直讓。`, tip: `${receiver}先開口。` }),
    even: (): Line => ({ answer: '兩人強度相近，誰都不想先讓。約好輪流：這次你讓、下次我讓。', tip: '約一個兩人都能喊的「暫停」暗號。' }),
  },
  longTerm: {
    golden: (giver: string, receiver: string, el: WuXing, flavor: string): Line => ({ answer: `${giver}的${el}正好補上${receiver}最缺、也最需要的那一塊（★黃金互補）：把需要${flavor}的事交給${giver}，${receiver}會輕鬆很多。`, tip: `${receiver}說出${giver}帶來的幫助。` }),
    overload: (el: WuXing): Line => ({ answer: PARTNER_OVERLOAD[el], tip: '約好吵架降溫規則：先離開 20 分鐘。' }),
    lack: (el: WuXing): Line => ({ answer: PARTNER_BLINDSPOT[el], tip: '把這類事列出來，輪流負責。' }),
  },
}

/* ───────────── 工作同事 coworker ───────────── */

export const COWORKER = {
  roles: {
    control: (ctrl: string, ruled: string): Line => ({ answer: `${ctrl}適合定目標、訂驗收標準；${ruled}拿到明確規格後推進最快。`, tip: `${ctrl}給規格時附完成標準，不要只給方向。` }),
    generate: (giver: string, receiver: string): Line => ({ answer: `${giver}負責出點子、產出初稿；${receiver}擅長整合、把關、補資源。`, tip: `${giver}先丟草稿，${receiver}回饋時先說能用的部分。` }),
    peerGap: (strong: string, weak: string): Line => ({ answer: `兩人路線相近；${strong}（偏強）適合扛進度和 deadline，${weak}（偏弱）適合規劃和風險檢查。`, tip: '每週對一次進度和風險清單。' }),
    peer: (): Line => ({ answer: '能力路線很像，容易搶同一塊。分「範圍」不分「角色」：各自負責一塊。', tip: '開工前寫下誰負責哪一塊。' }),
  },
  talk: {
    stemCombo: (): Line => ({ answer: `一點就通，討論很快有結論。`, tip: '收斂前確認對方是真的同意，不只是順著你。' }),
    stemClash: (): Line => ({ answer: `有些議題上出發點常常相反。`, tip: '開會先對齊目標，再談做法。' }),
    monthCombo: (): Line => ({ answer: `工作習慣合拍，交接很順。`, tip: null }),
    monthClash: (): Line => ({ answer: `一個想快、一個想穩，步調會撞。`, tip: '用書面排程對齊進度，不靠口頭。' }),
    gap: (strong: string, weak: string): Line => ({ answer: `${strong}講話快又直接，${weak}需要時間消化。`, tip: '重要的事用文字寫下來。' }),
    none: (): Line => ({ answer: '溝通沒有明顯的合或沖，照一般節奏即可。', tip: null }),
  },
  pitfall: {
    monthPunish: (kind: PunishKind): Line => ({ answer: `工作上容易出現${PUNISH_SHORT[kind]}。`, tip: '週會上公開感謝對方的貢獻。' }),
    monthHarm: (): Line => ({ answer: `小誤會容易累積。`, tip: '交辦事情時多確認一次期待。' }),
    jieCai: (): Line => ({ answer: '功勞、資源分配最容易計較。', tip: '分工與掛名事先講清楚。' }),
    shangGuan: (advisor: string, other: string): Line => ({ answer: `${advisor}的建議在${other}聽來像批評。`, tip: '先肯定一點，再提一個建議。' }),
    qiSha: (pressed: string, presser: string): Line => ({ answer: `${pressed}覺得被${presser}盯著，會下意識防衛。`, tip: `${presser}改問「卡在哪？」而不是「怎麼還沒好？」` }),
    ji: (giver: string, receiver: string, el: WuXing): Line => ({ answer: `${giver}很旺的${el}，剛好是${receiver}最吃不消的節奏：${giver}的習慣會讓${receiver}壓力倍增。`, tip: `${receiver}把需要的節奏先講出來。` }),
    none: (): Line => ({ answer: '沒有明顯的工作雷區。', tip: null }),
  },
  collab: {
    give: (giver: string, receiver: string, el: WuXing, golden: boolean): Line => ({ answer: `${giver}的${el}補${receiver}${golden ? '（★黃金互補）' : ''}：${ELEMENT_WORK_ROLE[el]}交給${giver}。`, tip: null }),
    lack: (el: WuXing): Line => ({ answer: `兩人都缺${el}：${ELEMENT_WORK_ROLE[el]}容易沒人做，指定一人負責或找第三人。`, tip: null }),
    control: (ctrl: string, ruled: string): Line => ({ answer: `${ctrl}定方向與驗收、${ruled}負責執行細節，分工最順。`, tip: null }),
    generate: (giver: string, receiver: string): Line => ({ answer: `${giver}發想、${receiver}收斂，一來一回效率最高。`, tip: null }),
    peer: (): Line => ({ answer: '各自負責一塊，定期交換進度，比一起做同一件事順。', tip: null }),
  },
}

/* ───────────── 生意合夥 business ───────────── */

export const BUSINESS = {
  split: {
    gap: (strong: string, weak: string): Line => ({ answer: `${strong}（偏強）適合開創：衝業績、跑客戶、對外談判；${weak}（偏弱）適合守成：控成本、管現金、對內流程。`, tip: '依這個分工寫進職責表。' }),
    bothStrong: (): Line => ({ answer: '兩個都想衝，缺一個守門員。', tip: '一定要外聘或指定財務控管的人。' }),
    bothWeak: (): Line => ({ answer: '兩人都偏穩，成長會慢。', tip: '訂一個外部的成長目標（例：每季新客數）。' }),
    give: (giver: string, receiver: string, el: WuXing): Line => ({ answer: `${giver}的${el}補${receiver}：${ELEMENT_WORK_ROLE[el]}交給${giver}。`, tip: null }),
    even: (): Line => ({ answer: '兩人強弱相近、各有所長：先依專長分「對外」和「對內」。', tip: '寫下各自負責的範圍。' }),
  },
  money: {
    jieCai: (): Line => ({ answer: '兩人都想多分一點：金錢風險在你們之間最高。', tip: '帳戶分開、每月對帳。' }),
    control: (ctrl: string, ruled: string): Line => ({ answer: `${ctrl}習慣拍板、掌握資源；${ruled}會感到被壓。`, tip: `寫一張「誰決定什麼」表，給${ruled}在自己的範圍內有否決權。` }),
    biJian: (): Line => ({ answer: '兩人平起平坐，五五分最容易僵持。', tip: '事先約定僵持時由誰做最後決定（或找第三方）。' }),
    generate: (giver: string): Line => ({ answer: `${giver}容易付出比較多卻沒算進去。`, tip: '每月記錄雙方投入的時間和資源。' }),
    ji: (giver: string, receiver: string, el: WuXing): Line => ({ answer: `${giver}很旺的${el}，剛好是${receiver}最容易被拖累的地方：${giver}的作風會放大${receiver}的財務壓力。`, tip: '單筆超過一定金額要兩人都同意。' }),
  },
  breakup: {
    monthClash: (): Line => ({ answer: `做事方式根本不同，忙起來最容易爆。`, tip: '先寫好退場條款。' }),
    yearClash: (): Line => ({ answer: `家庭背景與金錢觀差很多。`, tip: '先寫好退場條款。' }),
    shiShi: (): Line => ({ answer: '最容易因為「誰說了算」拆夥。', tip: '決策權寫進合約。' }),
    wuEn: (): Line => ({ answer: '最容易因為「我付出比較多」拆夥。', tip: '貢獻要量化、定期看。' }),
    stemClash: (): Line => ({ answer: `出發點相反，策略方向容易分歧。`, tip: '每季對一次長期方向。' }),
    none: (): Line => ({ answer: '命盤上沒有明顯的拆夥訊號，風險主要在制度沒寫清楚。', tip: null }),
  },
  system: {
    peer: '股權、分潤寫成書面，並約定僵持時怎麼決定',
    control: '做一張決策範圍表',
    money: '大額支出兩人都同意',
    exit: '先寫退場條款',
    fallback: '每季坐下來對一次帳和方向',
  },
}

/* ───────────── 家人朋友 kin ───────────── */

export const KIN = {
  ease: {
    relaxed: (): Line => ({ answer: '在一起很放鬆，不說話也不尷尬。', tip: null }),
    tense: (ctrl: string, ruled: string): Line => ({ answer: `${ruled}在${ctrl}面前會不自覺地繃著。`, tip: `${ctrl}少用命令句。` }),
    tension: (): Line => ({ answer: '感情在，但待太久就容易累。', tip: '見面時間短一點，品質高一點。' }),
    none: (): Line => ({ answer: '相處自在，偶爾需要找共同話題。', tip: null }),
  },
  boundary: {
    zhengCai: (ctrl: string): Line => ({ answer: `${ctrl}容易把關心變成管理。`, tip: `${ctrl}多問「你想怎麼做？」` }),
    shiShang: (giver: string): Line => ({ answer: `${giver}容易給太多建議、照顧過頭。`, tip: '對方沒問就先聽。' }),
    peer: (): Line => ({ answer: '兩人都不想被管，界線清楚，但容易各過各的。', tip: '固定一個見面或聯絡的節奏。' }),
    wuLi: (): Line => ({ answer: '太熟了反而少了分寸。', tip: '親近之中保留一點禮貌。' }),
    family: (): Line => ({ answer: `談到家裡長輩、過去的事最容易卡住。`, tip: '這類話題先約好時間再談。' }),
    none: (): Line => ({ answer: '界線感大致清楚，誰也不太會管誰。', tip: null }),
  },
  frequency: {
    harmony: (): Line => ({ answer: '每週見面也不膩，一起旅行也 OK。', tip: null }),
    steady: (): Line => ({ answer: '兩三週見一次剛好。', tip: null }),
    tension: (): Line => ({ answer: '少量、高品質最好：每月一次、兩三小時的聚會最舒服；旅行先從兩天一夜試。', tip: null }),
    monthClash: (): Line => ({ answer: '不建議長期一起做事（例如家族事業、合辦活動）。', tip: null }),
  },
  together: {
    favor: (giver: string, receiver: string, el: WuXing, role: '用神' | '喜神', act: string): Line => ({ answer: `${giver}的${el}正好是${receiver}${role === '用神' ? '最需要' : '用得上'}的能量：${act}`, tip: null }),
    shared: (el: WuXing, act: string): Line => ({ answer: `兩人都偏${el}：${act}`, tip: null }),
  },
}

/* ───────────── 五行共鳴白話解讀（§4.2.3） ───────────── */

export const RESONANCE_TEXT = {
  golden: (giver: string, receiver: string, el: WuXing, role: string, flavor: string) =>
    `${giver}的${el}剛好是${receiver}最缺、也最需要的（${role}）。${el}代表${flavor}；${el}這方面交給${giver}，${receiver}會輕鬆很多。`,
  complement: (giver: string, receiver: string, el: WuXing, flavor: string) => `${giver}的${el}補到${receiver}的短板（${flavor}）。`,
  favorOnly: (giver: string, receiver: string, el: WuXing, role: string) => `${receiver}的${el}不算少，但${giver}的${el}剛好是${receiver}的${role}，有加分。`,
  ji: (giver: string, receiver: string, el: WuXing) => `${giver}很旺的${el}是${receiver}的忌神：${giver}很自然的習慣，${receiver}可能覺得累。`,
  none: '五行分布相近，沒有明顯互補或共同盲區。',
  footnote: '百分比是各自命盤裡這個五行的占比，不是兩人比多少。',
}

/* ───────────── 方向 A：視角結論句、類型標籤、五行互補速查 ───────────── */

/** complement：雙向互補；oneway：只有一方補另一方；mirror：兩人命盤相同 */
export type GoodKind = 'complement' | 'oneway' | 'mirror' | 'harmony' | 'control' | 'generate' | 'peer'
export type WatchKind = 'clash' | 'ji' | 'jieCai' | 'lack' | 'tension' | 'none'
type LensKey = 'partner' | 'coworker' | 'business' | 'kin'

export const LENS_TAG: Record<GoodKind, string> = { complement: '互補型', oneway: '補位型', mirror: '同頻型', harmony: '默契型', control: '分工型', generate: '照顧型', peer: '平輩型' }

/** 只有單向補（giver → receiver）時的結論前半句：不寫「互相」「彼此」 */
export const LENS_GOOD_ONEWAY: Record<LensKey, (giver: string, receiver: string) => string> = {
  partner: (g, r) => `${g}剛好補到${r}缺的那一塊`,
  coworker: (g, r) => `${g}的強項正好補上${r}的空缺，分工很自然`,
  business: (g, r) => `${g}的專長和資源剛好補上${r}的缺口`,
  kin: (g, r) => `${r}在${g}身邊，能補到自己缺的能量`,
}

/** 兩人命盤相同時，速查的空狀態 */
export const QUICK_MIRROR = '兩人命盤相同，五行強弱一模一樣，沒有誰補誰；兩人都缺的部分要一起從外面補。'
export const QUICK_NONE = '兩人五行分布相近，沒有明顯誰補誰。'

/** oneway 由 LENS_GOOD_ONEWAY 帶人名產生，這裡留空 */
export const LENS_GOOD: Record<LensKey, Record<GoodKind, string>> = {
  partner: { complement: '你們剛好補到彼此缺的那一塊', oneway: '', mirror: '你們的命盤幾乎一模一樣，想法和步調很同頻', harmony: '你們生活上很有默契', control: '你們一個認真經營、一個守得住承諾', generate: '一個會照顧人、一個在身邊特別安心', peer: '你們像好朋友一樣平等自在' },
  coworker: { complement: '你們能力互補、分工很自然', oneway: '', mirror: '你們的思路和節奏幾乎一樣，一開口就懂對方', harmony: '你們溝通一點就通', control: '一個定方向、一個推進，分工清楚', generate: '一個出點子、一個收斂，一來一回很有效率', peer: '你們路線相近、各管一塊最順' },
  business: { complement: '你們的專長和資源剛好互補', oneway: '', mirror: '你們看事情的角度幾乎一樣，決策很快有共識', harmony: '你們對方向容易有共識', control: '一個敢拍板、一個能執行', generate: '一個衝前線、一個顧後方', peer: '你們平起平坐、各有所長' },
  kin: { complement: '你們能互相補到對方缺的能量', oneway: '', mirror: '你們像照鏡子一樣，很懂對方的脾氣', harmony: '在一起很放鬆、不說話也不尷尬', control: '一個習慣照顧、一個習慣被照顧', generate: '一個愛付出、一個很信任對方', peer: '你們像同輩一樣自在' },
}

export const LENS_WATCH: Record<LensKey, Record<WatchKind, string>> = {
  partner: { clash: '步調不同時先講開', ji: '累的時候把需要的休息說出口', jieCai: '錢和主導權先講好', lack: '容易一起忽略的事輪流負責', tension: '吵完記得有人先開口', none: '固定留時間好好聊' },
  coworker: { clash: '進度和做法用文字對齊', ji: '節奏不同時先講好期待', jieCai: '功勞和分工事先講清楚', lack: '沒人想接的工作指定一人負責', tension: '意見不同先對齊目標', none: '定期對一次進度' },
  business: { clash: '先把退場條款寫好', ji: '大額支出兩人都同意', jieCai: '帳戶分開、每月對帳', lack: '補不到的專業找外援', tension: '決策權寫進合約', none: '每季對一次帳和方向' },
  kin: { clash: '談到家裡的事先約好時間', ji: '見面短一點、品質高一點', jieCai: '借錢和人情先說清楚', lack: '一起找點新的共同話題', tension: '保留一點距離和禮貌', none: '維持固定聯絡的節奏' },
}

export const LENS_ENDING: Record<LensKey, string> = { partner: '就會越處越穩', coworker: '合作會越來越順', business: '這份合夥才走得長久', kin: '相處會越來越自在' }

export const LENS_QUICK: Record<LensKey, (giver: string, receiver: string, el: WuXing, flavor: string) => string> = {
  partner: (g, r, el) => `${g}命裡${el}旺，正好是${r}需要的能量；待在${g}身邊，${r}比較容易回穩。`,
  coworker: (g, r, el) => `${ELEMENT_WORK_ROLE[el]}交給${g}，${r}能省下很多力氣。`,
  business: (g, r, el) => `${g}的${el}補到${r}的缺口：${ELEMENT_WORK_ROLE[el]}可以由${g}主責。`,
  kin: (g, r, el, flavor) => `和${g}相處時，${r}比較容易補到${el}代表的${flavor}。`,
}

/* ───────────── 互動摩擦與避雷：只寫「什麼情境會擦槍走火＋怎麼避開」，不重複相處重點的句子 ───────────── */

export interface FrictionLine {
  /** 情境標題，例「計畫被打亂時」 */
  title: string
  answer: string
  tip: string
}

/** 各視角最常起摩擦的場景（沖的情境句用） */
export const LENS_SCENE: Record<LensKey, string> = { partner: '生活安排', coworker: '工作排程', business: '重大決策', kin: '家裡的安排' }

export const FRICTION = {
  clash: (scene: string): FrictionLine => ({ title: '計畫被打亂時', answer: `${scene}只要臨時變動，兩人步調就對不上，語氣容易一下子變衝。`, tip: '有變動先預告，給對方半天緩衝再決定。' }),
  punish: (kind: PunishKind): FrictionLine => ({ title: '覺得不公平時', answer: `摩擦多半不是當場爆發，而是心裡默默累積${PUNISH_SHORT[kind]}。`, tip: '每隔一陣子主動問一句：「最近有沒有哪裡覺得不公平？」' }),
  harm: (): FrictionLine => ({ title: '小事沒被注意到時', answer: '對方沒留意的小細節，很容易被解讀成「不在乎」。', tip: '在意的事直接說出口，不要期待對方猜到。' }),
  stemClash: (): FrictionLine => ({ title: '目標沒對齊時', answer: '兩人想要的結果不一樣卻沒講開，越討論越像在辯論。', tip: '討論前先各講一句「我希望最後變成什麼樣」。' }),
  jieCai: (lens: LensKey): FrictionLine => FRICTION_JIECAI[lens],
  shangGuan: (advisor: string, other: string): FrictionLine => ({ title: '給建議的時候', answer: `${advisor}的直話在${other}耳裡容易變成否定，好意反而成了心結。`, tip: `${advisor}先說一句認同，再提一個具體建議。` }),
  qiSha: (pressed: string, presser: string): FrictionLine => ({ title: '被催的時候', answer: `${presser}一著急就盯得很緊，${pressed}會覺得自己不被信任。`, tip: `${presser}先問進度卡在哪，再談時間。` }),
  pianCai: (ctrl: string, ruled: string): FrictionLine => ({ title: '熱度忽高忽低時', answer: `${ctrl}的熱情來得快也退得快，${ruled}容易不確定自己的位置。`, tip: `${ctrl}把答應的事講到具體日期。` }),
  ji: (giver: string, receiver: string, habit: string): FrictionLine => ({ title: '一方累了的時候', answer: `${receiver}狀態不好時，${giver}${habit}的那一面最容易讓人喘不過氣。`, tip: `${giver}察覺${receiver}話變少，就先放慢、少排行程。` }),
  gap: (strong: string, weak: string): FrictionLine => ({ title: '意見不同時', answer: `${strong}說話快、拍板也快，${weak}常常還沒想清楚就被決定了。`, tip: `${strong}講完先停三秒，問${weak}：「你的想法呢？」` }),
  tension: (): FrictionLine => ({ title: '相處時間太長時', answer: '在一起久了耐心會先用完，小事也容易被放大。', tip: '見面或合作的時間抓短一點，在還愉快的時候結束。' }),
}

/** 平輩又愛比較：錢、功勞、主導權，各視角換成該關係最常計較的東西 */
const FRICTION_JIECAI: Record<LensKey, FrictionLine> = {
  partner: { title: '談到錢和誰說了算時', answer: '誰付出得多、誰做決定，一旦算不清楚，小事也會翻成舊帳。', tip: '共同開銷和輪流做主的規則先約好，不靠默契。' },
  coworker: { title: '分功勞的時候', answer: '成果是誰的、誰在主管面前報告，沒講清楚就會暗中較勁。', tip: '開案時就寫好分工與掛名。' },
  business: { title: '分紅與加碼時', answer: '誰出的錢多、誰出的力多，兩人心裡的算法不一樣。', tip: '出資、出力怎麼換算成分紅，事先寫進合約。' },
  kin: { title: '借錢和人情往來時', answer: '一次沒還清的錢或人情，會在之後的相處裡默默記著。', tip: '借錢講好金額和期限，不方便就直接說不方便。' },
}

/** 兩人都偏旺：同一種脾氣撞在一起（和 ELEMENT_OVERLOAD 不同句，避免兩個分頁重複） */
export const FRICTION_OVERLOAD: Record<WuXing, Omit<FrictionLine, 'title'>> = {
  木: { answer: '兩人都愛開新局，事情一多就互相催，最後誰都收不了尾。', tip: '開新計畫前，先一起砍掉一件舊的。' },
  火: { answer: '情緒一起上來時沒有人踩煞車，一句氣話就能吵大。', tip: '約好暗號，任何一方喊停就先各自冷靜 20 分鐘。' },
  土: { answer: '兩人都習慣先等等看，該拍板的事一拖再拖，最後變成互相埋怨。', tip: '重要決定訂截止日，時間到就照當下最好的選項做。' },
  金: { answer: '兩人都覺得自己比較有道理，爭對錯時沒人願意先鬆口。', tip: '先講「我們要的是同一件事」，再談誰的做法。' },
  水: { answer: '想法都變得快，一件事反覆討論，最後沒人記得結論是什麼。', tip: '每次討論的最後一分鐘，把結論寫成一句話傳給對方。' },
}

/** 兩人都偏弱：都不擅長、互相等對方的事 */
export const FRICTION_BLINDSPOT: Record<WuXing, Omit<FrictionLine, 'title'>> = {
  木: { answer: '需要有人起頭的時候，兩人都在等對方，機會就這樣過去。', tip: '輪流當發起人：這個月你開頭、下個月換我。' },
  火: { answer: '心裡有感謝或不滿都悶著，對方只能用猜的。', tip: '每週說一件感謝對方的事、一件希望調整的事。' },
  土: { answer: '繳費、收尾這些瑣事都以為對方會做，最後兩人一起漏掉。', tip: '把例行瑣事列成清單，一人認領一半。' },
  金: { answer: '該說不的時候都不好意思開口，結果兩人一起吃悶虧。', tip: '事先約好底線，遇到時照約定拒絕，不用臨場硬撐。' },
  水: { answer: '有疑問都不想先問，誤會擺著不處理就越滾越大。', tip: '覺得怪怪的當天就問，問一句比猜一天省事。' },
}
export const FRICTION_OVERLOAD_TITLE = '同一種脾氣撞在一起時'
export const FRICTION_BLINDSPOT_TITLE = '兩人都不想碰的事'

/** 命盤上沒有明顯摩擦訊號時，各視角的日常避雷（至少補到 2 條） */
export const FRICTION_FALLBACK: Record<LensKey, FrictionLine[]> = {
  partner: [
    { title: '忙起來的時候', answer: '兩人都忙時，最容易把對方的情緒擺到最後。', tip: '再忙也留十分鐘，問一句「今天還好嗎？」' },
    { title: '習慣不同的時候', answer: '作息、整潔、花錢習慣的小差異，放久了會變成大不滿。', tip: '每個月挑一件小習慣好好談，不要一次清算。' },
  ],
  coworker: [
    { title: '交接不清楚時', answer: '口頭交代的事最容易漏，最後變成「我以為你知道」。', tip: '交辦事項一律留文字紀錄。' },
    { title: '分工重疊時', answer: '兩人都插手同一件事，反而拖慢進度。', tip: '開工前講清楚誰拍板、誰支援。' },
  ],
  business: [
    { title: '約定沒寫下來時', answer: '口頭講好的分潤和責任，半年後各自記得的版本會不一樣。', tip: '所有約定寫成書面，雙方簽名留存。' },
    { title: '方向要調整時', answer: '一方想轉向、另一方還在原路，雙方都覺得被對方拖累。', tip: '每季固定開一次方向會議再調整。' },
  ],
  kin: [
    { title: '太熟的時候', answer: '因為熟，講話少了分寸，一句玩笑也可能刺到人。', tip: '再熟也保留「謝謝」和「不好意思」。' },
    { title: '看不慣對方選擇時', answer: '對方的決定不合自己的意，忍不住就想給意見。', tip: '對方沒開口問，就先當聽眾。' },
  ],
}
