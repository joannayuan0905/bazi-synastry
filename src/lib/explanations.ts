/**
 * 白話文案集中處。每一種規則類型都必須有完整文案（測試會逐一檢查非空）。
 * 語氣原則：描述傾向而非斷言結果；困難處一定附上可以做的事。
 */
import type { PunishKind, RelationType } from './relations'
import type { WuXing } from './rules'
import { liuYueTitle, type PairMonth, type PairYear, type PersonTransit, type SingleMonth, type Tone, type TransitHit } from './liunian'
import type { PairResult, RuleKey, ScoreItem } from './synastry'

export interface Explanation {
  /** 白話意義：日常相處像什麼 */
  meaning: string
  /** 默契亮點 */
  highlight: string
  /** 容易卡關的點 */
  friction: string
  /** 實用溝通建議 */
  advice: string
}

export const TEN_GODS = ['比肩', '劫財', '食神', '傷官', '偏財', '正財', '七殺', '正官', '偏印', '正印'] as const
export type TenGodName = (typeof TEN_GODS)[number]

/** 日主互看：「我」看「對方」為某十神時的相處樣貌 */
export const DAY_MASTER_EXPLANATIONS: Record<TenGodName, Explanation> = {
  比肩: {
    meaning: '像同一隊的夥伴，價值觀和步調相近，很多事不用多解釋就懂。',
    highlight: '有共同話題，做決定快，彼此尊重對方的獨立。',
    friction: '兩人都習慣照自己的方式來，誰也不讓誰的時候容易僵住。',
    advice: '事先分好各自主導的範圍；意見不同時，先說「我懂你的考量」再談自己的想法。',
  },
  劫財: {
    meaning: '像一起打拚、也會互相較勁的戰友，講義氣，也很在意公平。',
    highlight: '遇到難關會挺對方，一起行動很有衝勁。',
    friction: '金錢、功勞和主導權容易變成計較的地方。',
    advice: '共同開銷與分工講清楚，最好寫下來；把較勁轉成一起對外的目標。',
  },
  食神: {
    meaning: '在對方面前比較放鬆，願意分享、照顧，也喜歡一起享受生活。',
    highlight: '相處舒服有生活感，一起吃飯散步就很開心。',
    friction: '太舒適時容易懶得談正事，或一方默默付出太多而沒說。',
    advice: '定期問一句「最近有沒有覺得不公平的地方」；享受之外也排時間處理現實的事。',
  },
  傷官: {
    meaning: '對對方常有很多想法和建議，互動有火花，也容易變成辯論。',
    highlight: '能激發彼此的創意，聊天不會無聊。',
    friction: '建議聽在對方耳裡可能像批評，讓人覺得被否定。',
    advice: '先肯定再建議，一次只談一件事；開口前問「你想聽意見，還是先聽你說就好？」',
  },
  偏財: {
    meaning: '覺得對方新鮮有趣，互動輕鬆隨性。',
    highlight: '一起探索新地方、新事物特別合拍。',
    friction: '投入程度可能忽冷忽熱，讓對方不確定你有多認真。',
    advice: '把在意說出口，在固定的時間出現；重要的約定具體到日期。',
  },
  正財: {
    meaning: '把對方當成值得長期經營、踏實可靠的對象。',
    highlight: '願意付出，重視生活安排與穩定感。',
    friction: '關心容易變成管理，感情也可能變得太務實。',
    advice: '照顧生活之餘，留空間給浪漫和對方的自主；多問「你想怎麼做？」',
  },
  七殺: {
    meaning: '感受到對方的氣場與要求，相處有挑戰感，也有被推著成長的力量。',
    highlight: '對方能逼出你的潛力，讓你更有紀律。',
    friction: '容易覺得被管、被要求，下意識想防衛。',
    advice: '有壓力時直接說出感受而不是反擊；約定一個彼此都能喊「暫停」的方式。',
  },
  正官: {
    meaning: '尊重對方，願意配合彼此的規矩與承諾。',
    highlight: '關係有秩序、可信任，適合一起做長期規劃。',
    friction: '太在意對方的評價時，可能壓抑真實的想法。',
    advice: '在守約之外，也練習說出不同意見；對方的標準不等於你的價值。',
  },
  偏印: {
    meaning: '從對方身上得到另類的啟發，有種說不清的理解與吸引。',
    highlight: '能聊深層、抽象的話題，彼此有獨特的默契。',
    friction: '想法跳躍、不容易說清楚，各自腦補的情況多。',
    advice: '把直覺換成具體的句子；重要的事用文字再確認一次。',
  },
  正印: {
    meaning: '覺得被對方照顧、包容與支持。',
    highlight: '在對方身邊有安全感，被理解、也願意倚靠。',
    friction: '習慣被照顧之後，對方可能會累，你也可能變得依賴。',
    advice: '記得回饋與道謝；主動分擔一兩件對方在意的事。',
  },
}

export const ELEMENT_FLAVOR: Record<WuXing, string> = {
  木: '成長、規劃與向前的動力',
  火: '熱情、表達與行動力',
  土: '穩定、承擔與落地',
  金: '決斷、原則與條理',
  水: '思考、彈性與溝通',
}

/** 除日主互看外，每一種規則類型的通用文案 */
export const RULE_EXPLANATIONS: Record<Exclude<RuleKey, 'dayMaster'>, Explanation> = {
  stemCombo: {
    meaning: '天干五合像兩種個性一拍即合，想法容易靠攏，彼此有自然的吸引力。',
    highlight: '溝通順，容易找到共識，第一印象通常不錯。',
    friction: '太快走到一起，可能略過了彼此真正的差異。',
    advice: '合拍時也確認一下對方是真的同意，而不只是順著你。',
  },
  stemClash: {
    meaning: '天干相沖代表某些面向的出發點相反，像一個想往東、一個想往西。',
    highlight: '觀點互補，能幫對方看見自己的盲點。',
    friction: '意見交鋒時容易各說各話，語氣也會變硬。',
    advice: '先確認彼此要的結果其實一樣，再討論方法；吵到一半可以先停下來喝口水。',
  },
  sixCombo: {
    meaning: '地支六合像生活習慣上的默契，不必多說就能互相配合。',
    highlight: '日常相處自然，願意為對方調整一點點。',
    friction: '為了維持和氣，可能把小小的不滿壓下來。',
    advice: '默契之外，隔一段時間把累積的小事說開，關係會更輕盈。',
  },
  halfTrine: {
    meaning: '半合像兩人在同一個方向上有共同的動力，一起做事容易有成果。',
    highlight: '合作順手，有「我們是一隊」的感覺。',
    friction: '如果只靠一起做事連結，閒下來時可能不知道聊什麼。',
    advice: '除了合作，也安排一些沒有目的、單純待在一起的時間。',
  },
  trine: {
    meaning: '三合局是兩人合起來才湊齊的完整局，像拼圖缺的那塊剛好在對方手上。',
    highlight: '在一起時能量被放大，很適合合作或一起規劃未來。',
    friction: '容易太依賴對方來補足自己的部分。',
    advice: '把「我們一起」當作加分，也各自保留獨立做事的能力與空間。',
  },
  clash: {
    meaning: '地支六沖像兩種生活節奏迎面相遇，有刺激也有碰撞。',
    highlight: '彼此帶來變化，關係不容易流於平淡。',
    friction: '作息、步調、做決定的方式容易對撞。',
    advice: '承認節奏不同是正常的；重要安排提早說，行程之間留一點緩衝。',
  },
  harm: {
    meaning: '六害像小地方的誤會慢慢累積，不是大衝突，而是「你怎麼沒想到我」的小委屈。',
    highlight: '願意講開的話，反而能更了解彼此在意的細節。',
    friction: '沒說出口的期待，容易變成暗暗的心結。',
    advice: '有委屈當天就用平靜的語氣說出來，不要讓對方用猜的。',
  },
  punish: {
    meaning: '相刑像相處中反覆出現的拉扯與磨合，常發生在「我是為你好」的地方。',
    highlight: '磨合過後，彼此會更清楚對方的界線。',
    friction: '容易互相要求、挑剔，情急時說出重話。',
    advice: '對事不對人；覺得被冒犯時描述自己的感受，不翻舊帳。',
  },
  complement: {
    meaning: '五行互補：一方偏弱的五行，剛好是另一方偏旺的，像對方手上有你缺的那份能量。',
    highlight: '相處時常會覺得「有你在，某些事變簡單了」。',
    friction: '補位的一方久了可能覺得總是自己在撐。',
    advice: '說出對方帶給你的幫助；也找機會在對方需要的地方回補。',
  },
  sharedLack: {
    meaning: '兩人同缺一種五行，在某些事情上會一起略過，相處舒服但有共同盲點。',
    highlight: '彼此很能理解對方的弱項，不會互相苛責。',
    friction: '需要那份特質的時候，兩人可能都不想出手。',
    advice: '把共同的弱項列出來，約好輪流負責，或找外部的人或工具幫忙。',
  },
  favorYong: {
    meaning: '對方命局中旺的五行，正是你的用神：跟對方在一起，常會不自覺補上你最需要的那股力量。',
    highlight: '在對方身邊比較容易找回平衡，做事也更順。',
    friction: '容易把「需要對方」和「喜歡對方」混在一起，對方也可能感到責任重。',
    advice: '把對方帶給你的幫助具體說出來；同時也想想你能回饋對方什麼。',
  },
  favorXi: {
    meaning: '對方命局中旺的五行，是你的喜神：對方的強項剛好能輔助你，相處時多半是加分的。',
    highlight: '對方的做事方式或氣質，會讓你覺得被支持。',
    friction: '加分是溫和的，不必期待對方解決你所有的問題。',
    advice: '多跟對方請教他擅長的事，也讓對方知道這對你有幫助。',
  },
  favorJi: {
    meaning: '對方命局中旺的五行，剛好是你的忌神：對方的某種強項，恰是你容易被放大壓力的地方。',
    highlight: '換個角度看，對方能讓你更早察覺自己的失衡。',
    friction: '對方很自然的習慣，可能讓你覺得累或被推著走。',
    advice: '把自己的界線和恢復方式說清楚；這不是誰的錯，而是需要調整距離感。',
  },
}

/** 相刑的種類補充 */
export const PUNISH_FLAVOR: Record<PunishKind, string> = {
  無恩之刑: '「無恩之刑」常表現為付出不被看見的感覺，記得多說一句謝謝。',
  恃勢之刑: '「恃勢之刑」常表現為誰比較有道理、誰說了算的拉鋸，可以約好輪流主導。',
  無禮之刑: '「無禮之刑」常因為太熟而少了分寸，親密之中也保留一點禮貌。',
  自刑: '「自刑」是兩人在同一點上都容易自我糾結，別把對方的情緒全扛在自己身上。',
}

export const SPOUSE_NOTE = {
  day: '這一條落在兩人的日柱，日支是夫妻宮、日干是本人，最貼近日常相處與親密關係，感受會特別明顯。',
}

/** 依明細項目取得完整白話文案（不會回傳空白） */
export function explainItem(it: ScoreItem): Explanation & { extra: string[] } {
  const extra: string[] = []
  let base: Explanation
  if (it.rule === 'dayMaster') {
    base = DAY_MASTER_EXPLANATIONS[it.detail as TenGodName] ?? DAY_MASTER_EXPLANATIONS.比肩
  } else if (it.rule) {
    base = RULE_EXPLANATIONS[it.rule]
  } else {
    base = {
      meaning: '這是分數封頂調整：同一類規則出現太多次時，加減分會被限制在上限內，避免單一類別左右總分。',
      highlight: '讓分數反映整體，而不是某一種干支關係的堆疊。',
      friction: '封頂不代表這些互動不存在，只是不再重複計分。',
      advice: '展開同類別的其他項目，看看它們各自代表什麼。',
    }
  }
  if (it.rule === 'punish' && it.detail) extra.push(PUNISH_FLAVOR[it.detail as PunishKind])
  if (it.spouse) extra.push(SPOUSE_NOTE.day)
  if (it.element) extra.push(`${it.element}代表${ELEMENT_FLAVOR[it.element]}。`)
  return { ...base, extra }
}

/** 合盤三句摘要（亮點／卡關／建議）：取加分最多與扣分最多的明細，套用上面的白話文案 */
export function pairTakeaways(r: PairResult): { highlight: string; friction: string; advice: string } {
  const ranked = r.items.filter((i) => i.rule && i.points !== 0).sort((x, y) => y.points - x.points)
  const best = ranked.find((i) => i.points > 0)
  const worst = ranked.findLast((i) => i.points < 0)
  const focus = worst ?? best
  return {
    highlight: best
      ? `亮點（${best.category}）：${explainItem(best).highlight}`
      : '亮點：沒有特別突出的加分組合，相處品質主要看日常經營。',
    friction: worst
      ? `卡關（${worst.category}）：${explainItem(worst).friction}`
      : '卡關：沒有明顯扣分的干支關係，小摩擦多半來自生活習慣的差異。',
    advice: `建議：${focus ? explainItem(focus).advice : '固定留一段兩人好好聊天的時間，把彼此在意的小事說開。'}`,
  }
}

/* ───────────── 流年／流月 ───────────── */

/** 流年（流月）天干對日主的十神主題 */
export const TEN_GOD_YEAR_THEME: Record<TenGodName, string> = {
  比肩: '自我主張與同儕的一年：想照自己的節奏走，也容易遇到志同道合或意見相左的人。',
  劫財: '合作與競爭並存：資源、金錢的分配需要多溝通，適合找夥伴一起衝。',
  食神: '放鬆、享受與表達：生活感提升，適合培養興趣、好好照顧身心。',
  傷官: '想突破、想表達：點子多，說話容易直接，留意語氣就能化為創意。',
  偏財: '機會與社交變多：適合嘗試新事物，留意衝動花費。',
  正財: '務實經營：重視收入、責任與生活安排，適合規劃長期目標。',
  七殺: '壓力與挑戰變多：外界要求提高，是鍛鍊的一年，記得照顧體力與情緒。',
  正官: '責任與秩序：適合承擔角色、建立規範，也會更在意別人的看法。',
  偏印: '內省與學習：想法多、想獨處，適合進修研究，留意別想太多。',
  正印: '被支持與充電：容易得到長輩或貴人的幫助，適合學習與休養。',
}

/** 流年／流月干支引動命局時的白話描述 */
export const TRANSIT_RELATION_TEXT: Record<RelationType, string> = {
  stemCombo: '天干相合，容易遇到談得來的人事，合作與協調較順。',
  stemClash: '天干相沖，原本的想法容易被挑戰，保留一點彈性會比較好過。',
  sixCombo: '地支六合，帶來牽引與連結，人際與感情的互動變多。',
  halfTrine: '地支半合，帶動同方向的力量，適合推進一起的計畫。',
  trine: '地支三合，形成完整的助力，適合一起完成較大的目標。',
  clash: '地支相沖，代表變動與調整，生活節奏可能被打亂，也可能是改變的契機。',
  harm: '地支相害，小摩擦與誤會較多，凡事多確認一次。',
  punish: '地支相刑，壓力與拉扯感較明顯，放慢腳步、說清界線。',
}

export const FOCUS_TEXT = {
  夫妻宮: '落在日支（夫妻宮），感情與日常相處最有感。',
  月柱: '落在月柱，家庭、工作環境與作息較有感。',
} as const

export const FAVOR_ROLE_TEXT: Record<string, string> = {
  用神: '正好是用神，整體較得力',
  喜神: '是喜神，有輔助的力量',
  閒神: '是閒神，影響平平',
  仇神: '是仇神，需要多一點耐心',
  忌神: '是忌神，壓力感較明顯，宜多休息調節',
}

export function hitText(h: TransitHit): string {
  return `${h.text}。${TRANSIT_RELATION_TEXT[h.relation.type]}${h.focus ? FOCUS_TEXT[h.focus] : ''}`
}

/** 個人流年主題與喜忌：{ theme, favor } */
export function personYearText(p: PersonTransit, gzGan: string) {
  const g = p.favor.find((f) => f.part === '干')!
  const z = p.favor.find((f) => f.part === '支')!
  return {
    theme: `流年天干${gzGan}為「${p.ganTenGod}」，${TEN_GOD_YEAR_THEME[p.ganTenGod as TenGodName]}`,
    favor: `流年天干屬${g.element}，${FAVOR_ROLE_TEXT[g.role]}；地支屬${z.element}，${FAVOR_ROLE_TEXT[z.role]}。`,
  }
}

const TONE_ADVICE = {
  harmony: '適合一起規劃、約會，或談需要共識的事。',
  steady: '節奏平穩，維持日常的小儀式與固定的聊天時間就很好。',
  /** 平穩但有夫妻宮引動（合與沖互相抵銷，或影響輕微） */
  mixed: '有起有落，整體仍算平穩；遇到不順時多一句體諒就好。',
  tension: '容易累積情緒或被外務打亂；重要決定放慢，多一點確認與體諒。',
} as const

/** 夫妻宮被流月引動時，依關係類型描述日常感受 */
const MONTH_FOCUS_FEEL: Record<RelationType, string> = {
  stemCombo: '想法容易靠攏',
  stemClash: '想法容易各執一詞',
  sixCombo: '互動較有溫度',
  halfTrine: '比較容易一起推動事情',
  trine: '比較容易一起推動事情',
  clash: '生活步調容易被打亂',
  harm: '容易有小誤會',
  punish: '說話容易比較衝、互相要求',
}

/** 流月白話建議：先說最明顯的引動，再給語氣溫和的建議 */
export function monthAdvice(m: PairMonth): string {
  const focusHits = [m.a, m.b].flatMap((p) =>
    p.hits.filter((h) => h.focus === '夫妻宮' && h.points !== 0).map((h) => ({ who: p.name, h })),
  )
  const parts = focusHits.map(({ who, h }) => `${who}的夫妻宮逢${h.relation.label}，${MONTH_FOCUS_FEEL[h.relation.type]}`)
  if (!parts.length) {
    const yong = [m.a, m.b].filter((p) => p.favor.some((f) => f.role === '用神'))
    if (yong.length) parts.push(`流月五行是${yong.map((p) => p.name).join('、')}的用神，做事較順手`)
  }
  const tone = m.tone === 'steady' && focusHits.length ? 'mixed' : m.tone
  return (parts.length ? `${parts.join('；')}。` : '') + TONE_ADVICE[tone]
}

/** 單人流月：月柱（工作環境）被引動時的單人版感受 */
const SINGLE_MONTH_WORK_FEEL: Record<RelationType, string> = {
  stemCombo: '和主管同事的合作比較好談',
  stemClash: '工作上的想法容易被挑戰，先聽完再回應',
  sixCombo: '職場往來變多，適合約人談合作',
  halfTrine: '手上的專案比較推得動',
  trine: '手上的專案比較推得動',
  clash: '工作或作息容易臨時變動，行程多留空檔',
  harm: '職場容易有小誤會，重要事項用文字確認',
  punish: '工作要求和壓力變多，做不完的及早說明',
}

/** 單人流月結尾建議（單人語氣，不寫兩個人） */
export const SINGLE_TONE_ADVICE: Record<Tone, string> = {
  harmony: '這個月做事比較順，想推進的計畫或要談的事可以排在這段時間。',
  steady: '節奏平穩，照原本的安排進行，維持固定作息就好。',
  tension: '這個月容易被外務打亂，重要決定多留幾天確認，行程別排太滿。',
}

/** 單人流月白話建議（IA_SPEC §3.3）：先寫夫妻宮、月柱的引動，沒有再看喜忌，最後接調性建議 */
export function singleMonthAdvice(m: SingleMonth): string {
  const parts: string[] = []
  for (const h of m.transit.hits) {
    if (h.focus === '夫妻宮' && h.points !== 0) parts.push(`夫妻宮逢${h.relation.label}，${MONTH_FOCUS_FEEL[h.relation.type]}`)
    else if (h.focus === '月柱') parts.push(`工作環境逢${h.relation.label}，${SINGLE_MONTH_WORK_FEEL[h.relation.type]}`)
  }
  if (!parts.length) {
    const roles = m.transit.favor.map((f) => f.role)
    if (roles.includes('用神')) parts.push('流月五行是你的用神，做事較順手')
    else if (roles.includes('忌神')) parts.push('流月五行是你的忌神，重要決定可以多留一週緩衝')
  }
  return (parts.length ? `${parts.join('；')}。` : '') + SINGLE_TONE_ADVICE[m.tone]
}

/** 開頭一句：寫出兩人名字與具體做法（不寫「今年」，選到過去或未來年份也通順） */
const YEAR_OPENING: Record<PairYear['tone'], (a: string, b: string) => string> = {
  harmony: (a, b) => `這一年兩人整體助力多於阻力，${a}和${b}可以趁這一年把想一起做的計畫排進行事曆。`,
  steady: (a, b) => `這一年整體起伏不大，${a}和${b}維持每週固定一起吃頓飯或通一次電話的節奏就很夠。`,
  tension: (a, b) => `這一年外在變動偏多，${a}和${b}容易都比較忙或比較累；不代表關係不好，可以提前講好各自需要休息的時間。`,
}

/** 「{year} 年相處節奏提醒」：第一句總結、中間是具體提醒、最後一句是限制說明 */
export function yearRhythm(y: PairYear): string[] {
  const out: string[] = [YEAR_OPENING[y.tone](y.a.name, y.b.name)]
  const focus = [y.a, y.b].flatMap((p) => p.hits.filter((h) => h.focus === '夫妻宮').map((h) => ({ who: p.name, h })))
  for (const { who, h } of focus)
    out.push(`${who}的日支（夫妻宮，代表最親密的關係）遇到流年${h.relation.label}：${TRANSIT_RELATION_TEXT[h.relation.type]}`)
  if (!focus.length) out.push('流年本身看不出特別牽動兩人感情的地方，留意平常最常一起相處的時段，例如週末和下班後。')
  const good = y.months.filter((m) => m.tone === 'harmony')
  const hard = y.months.filter((m) => m.tone === 'tension')
  if (good.length) out.push(`較和諧的月份：${good.map(liuYueTitle).join('、')}，兩人可以把旅行、重要對話或一起做的決定排在這幾個月。`)
  if (hard.length) out.push(`需要多些耐心的月份：${hard.map(liuYueTitle).join('、')}，可以提前把週末留給休息，敏感話題改在兩人精神好的時候當面聊。`)
  out.push('流年流月只描述外在節奏的傾向，真正決定相處品質的，仍是兩人願不願意溝通與調整。')
  return out
}
