/**
 * 單人大運／流年白話解說（純函式，不依賴 DOM）。
 * 依據：日主、喜用神（analyzeStrength）、運勢干支的十神、與原局的刑沖合害（mergeRelations 去重）。
 * 天干五合只寫「甲己合」，不判斷五合後是否成化。
 */
import { GAN_WUXING, ZHI_WUXING, tenGod, type Chart, type PillarKey } from './bazi'
import type { TenGodName } from './explanations'
import { branchRelations, mergeRelations, stemRelations, type RelationType } from './relations'
import { TRANSIT_WEIGHTS as TW, type WuXing } from './rules'
import { HIDDEN, analyzeStrength, groupFor, type FavorRole, type GodGroup } from './strength'

export type FortuneKind = '大運' | '流年'
export type FortuneTone = 'favorable' | 'neutral' | 'pressure'

export const FORTUNE_TONE_LABEL: Record<FortuneTone, string> = {
  favorable: '順勢支持期',
  neutral: '平穩調整期',
  pressure: '壓力警戒期',
}

export const FORTUNE_DISCLAIMER = '※ 特殊格局（從格、專旺等）需人工判讀，這裡只用扶抑＋簡化調候。'

export interface FortuneRelation {
  type: RelationType
  /** 例如「甲己合」「寅申沖（兼刑）」；同一組干支只出現一次 */
  label: string
  /** 被引動的原局位置，例如「年支、日支」 */
  where: string
  text: string
}

export interface FortuneReading {
  kind: FortuneKind
  ganZhi: string
  ganTenGod: string
  zhiTenGod: string
  favor: { gan: { element: WuXing; role: FavorRole }; zhi: { element: WuXing; role: FavorRole } }
  tone: FortuneTone
  toneLabel: string
  score: number
  /** 這個日主在這段期間容易遇到的情境 */
  scene: string
  /** 喜忌判斷：順勢／平穩／警戒 */
  outlook: string
  relations: FortuneRelation[]
  /** 開頭兩秒讀懂的白話總結（≤ 24 字，無術語） */
  headline: string
  /** 四個固定生活面向，每個 1–2 句，無術語 */
  domains: FortuneDomains
  /** 財運資源（單人規則速覽第 5 欄；不進 DOMAIN_KEYS，保護既有 4 欄） */
  money: string
  disclaimer: string
}

export const DOMAIN_KEYS = ['work', 'people', 'love', 'health'] as const
export type DomainKey = (typeof DOMAIN_KEYS)[number]
export type FortuneDomains = Record<DomainKey, string>
export const DOMAIN_LABEL: Record<DomainKey, string> = {
  work: '工作方面要注意什麼',
  people: '人際關係方面要注意什麼',
  love: '感情運方面要注意什麼',
  health: '健康方面要注意什麼',
}

/** 單人頁規則速覽 5 欄（IA_SPEC §2.7）；DOMAIN_KEYS（4 欄）維持不動 */
export const SINGLE_DOMAIN_KEYS = ['work', 'money', 'love', 'people', 'health'] as const
export type SingleDomainKey = (typeof SINGLE_DOMAIN_KEYS)[number]
export const SINGLE_DOMAIN_LABEL: Record<SingleDomainKey, string> = {
  work: '工作轉職',
  money: '財運資源',
  love: '感情婚姻',
  people: '家庭人際',
  health: '健康心態',
}
export const singleDomainText = (f: FortuneReading, k: SingleDomainKey): string => (k === 'money' ? f.money : f.domains[k])

export const DAY_MASTER_PERSONA: Record<string, string> = {
  甲: '甲木日主像大樹，做事講原則，總想一路往上長',
  乙: '乙木日主像藤蔓花草，柔軟有韌性，擅長借力與協調',
  丙: '丙火日主像太陽，熱情外放，喜歡被看見',
  丁: '丁火日主像燭光，細膩專注，重視身邊少數人的溫度',
  戊: '戊土日主像高山，穩重可靠，習慣把事情扛下來',
  己: '己土日主像田園，包容務實，常默默照顧身邊的人',
  庚: '庚金日主像刀斧，果斷直接，重效率也重義氣',
  辛: '辛金日主像珠玉，敏銳講究，對自己要求很高',
  壬: '壬水日主像大河，腦筋靈活，喜歡流動和變化',
  癸: '癸水日主像雨露，心思細、直覺強，很會觀察',
}

const SCENE: Record<TenGodName, string> = {
  比肩: '身邊同類型的人變多，想照自己的方式做事，自主意識變強。',
  劫財: '合作和競爭同時出現，資源、功勞、金錢怎麼分，容易變成焦點。',
  食神: '比較想放鬆、享受和表達，作品、興趣或生活品質會被放大。',
  傷官: '想突破框架、說真話，點子很多，但也容易跟規則或主管碰撞。',
  偏財: '機會、人脈和進出的錢變多，適合試新領域，也容易分心。',
  正財: '重心放在收入、責任和生活安排，凡事講實際、按部就班。',
  七殺: '外在要求和壓力變大，常被推著做決定，是練抗壓的時候。',
  正官: '容易被賦予角色或責任，會更在意規矩、名聲和別人的評價。',
  偏印: '想法變多、想獨處，適合研究、進修或冷門專業，也容易想太多。',
  正印: '比較容易得到長輩、主管或制度的照顧，適合學習、考證照和充電。',
}

const ZHI_FEEL: Record<GodGroup, string> = {
  比劫: '凡事想自己來，也常不自覺跟同儕比較',
  印: '會想被照顧、想休息充電',
  食傷: '會想表現、想把東西做出來',
  財: '常忙著賺錢和打理現實',
  官殺: '被要求、被管理的感覺比較多',
}

const HEAD: Record<TenGodName, string> = {
  比肩: '自己作主的念頭變強',
  劫財: '合作與競爭同時變多',
  食神: '比較想放鬆、做喜歡的事',
  傷官: '點子多，也容易想打破規矩',
  偏財: '機會和邀約變多',
  正財: '重心放在收入和生活安排',
  七殺: '外在要求變多、壓力偏大',
  正官: '容易被交付角色和責任',
  偏印: '想法變多，也比較想獨處',
  正印: '容易得到照顧和學習機會',
}

const HEAD_TONE: Record<FortuneTone, string> = {
  favorable: '，可以主動一點',
  neutral: '，穩穩安排就好',
  pressure: '，記得留喘氣空間',
}

/** 工作：上班族日常情境（大運、流年共用主句，另接不同尺度的語氣句） */
const WORK: Record<TenGodName, string> = {
  比肩: '傾向想自己負責一整塊，開會時先把分工講清楚，比較不會撞到同事的範圍。',
  劫財: '容易遇到跟同事搶資源或功勞的情況，合作案先用文字講好誰負責什麼。',
  食神: '比較有機會把專長做成看得到的成果，與其趕進度，可以先把品質顧好。',
  傷官: '點子多、容易想改流程，提案前先跟主管私下對焦，別在會議上當場硬槓。',
  偏財: '新案子和外部邀約容易變多，同時接太多線容易收不回來，先排優先順序。',
  正財: '重心容易放在薪水和預算上，把手上的例行工作做穩，比一直衝刺划算。',
  七殺: '容易接到高標準或臨時交辦的任務，先排優先順序，做不完的及早跟主管講。',
  正官: '比較有機會被交付新角色或參與考核，照流程把文件備齊，會比較省事。',
  偏印: '想法變多，適合進修或換個角度解題，做決定前找同事聊一下，免得鑽牛角尖。',
  正印: '比較容易遇到願意帶你的主管或前輩，有人願意教時可以大方問、大方接受。',
}

const WORK_TONE: Record<FortuneKind, Record<FortuneTone, string>> = {
  大運: {
    favorable: '這幾年整體助力偏多，想換跑道或爭取升遷可以早點準備。',
    neutral: '這幾年助力和阻力差不多，穩定累積比大轉換划算。',
    pressure: '這幾年壓力容易偏多，換工作這類大決定可以多評估一段時間。',
  },
  流年: {
    favorable: '這一年做事傾向比較順手，想爭取的機會可以主動開口。',
    neutral: '這一年節奏偏平穩，把手上的事穩穩做完就很不錯。',
    pressure: '這一年工作量容易偏重，可以留意別一口氣答應太多事。',
  },
}

/** 財運資源：每句含「對象或門檻＋動作」 */
export const MONEY: Record<TenGodName, string> = {
  比肩: '花錢容易照自己的意思，和朋友一起消費或分攤時，先講好各自出多少。',
  劫財: '朋友合資、借貸的邀約偏多，超過一個月薪水的金額先講好期限再談。',
  食神: '花在興趣和吃喝上的錢容易變多，每月先撥固定額度給生活享受，用完就停。',
  傷官: '容易想把錢投入新點子或學費，花大錢前先寫下預算上限，再找信任的朋友討論。',
  偏財: '進帳管道容易變多，副業或接案的錢先分一個帳戶存，別直接拿去加碼。',
  正財: '收入傾向穩定，適合每月固定把薪水的一成轉進儲蓄或定期定額。',
  七殺: '突發支出容易變多，先留三到六個月生活費當緊急預備金。',
  正官: '薪資或職位調整的機會較多，談薪前先查同業行情，把要求寫成具體數字。',
  偏印: '容易想花錢在進修或冷門興趣上，報名前先看清楚課綱與退費規定。',
  正印: '家人資助或公司補助比較容易出現，接受前先講清楚有沒有附帶條件。',
}

export const MONEY_TONE: Record<FortuneKind, Record<FortuneTone, string>> = {
  大運: {
    favorable: '這幾年資源助力偏多，可以規劃長期的理財或進修投資。',
    neutral: '這幾年收支傾向平穩，先把記帳和儲蓄習慣固定下來。',
    pressure: '這幾年開銷容易偏多，大額投資或借錢給人前多評估一段時間。',
  },
  流年: {
    favorable: '這一年進帳傾向比較順，想談加薪或接案可以主動開口。',
    neutral: '這一年收支起伏不大，每月檢查一次固定支出就好。',
    pressure: '這一年容易有計畫外的花費，分期付款與大額採購先放一週再決定。',
  },
}

/** 人際：大運講十年的長期傾向 */
const PEOPLE_DY: Record<TenGodName, string> = {
  比肩: '朋友和同儕圈容易變活躍，但兩邊都想作主時容易僵住，記得給彼此空間。',
  劫財: '人情跟金錢容易混在一起，借錢給朋友或一起出資前可以多想一下。',
  食神: '跟人相處傾向比較放鬆，容易因為興趣或吃飯聚會認識新朋友。',
  傷官: '說話容易比較直，在團體裡發表意見前先聽完別人講，比較不傷感情。',
  偏財: '社交圈容易變大，新認識的人不少，老朋友也可以記得定期聯絡。',
  正財: '比較重視承諾和責任，關心家人的時候，可以留意別變成管東管西。',
  七殺: '壓力大時容易把情緒帶回家，累了可以直接跟家人說，不要用冷戰代替溝通。',
  正官: '在團體裡容易被當成可靠的人，但也容易太在意別人怎麼看你。',
  偏印: '比較想一個人靜一靜，跟親近的人說一聲，免得被誤會是疏遠。',
  正印: '長輩和家人的照顧容易變多，也適合慢慢修補以前卡住的關係。',
}

/** 人際：流年一定寫出「對象＋做法」 */
const PEOPLE_LN: Record<TenGodName, string> = {
  比肩: '跟同事容易各有主張，可以先約對方喝杯咖啡把分工聊開，再進會議。',
  劫財: '朋友找你借錢或合資的機會偏多，可以先講好金額和期限，再決定要不要。',
  食神: '這一年適合約朋友週末吃早午餐或一起出門走走，聊天比悶在家更能放鬆。',
  傷官: '跟主管溝通容易講太直，重要的事可以會前先傳文字重點，再當面談。',
  偏財: '新的邀約容易變多，可以每月留一個晚上約老朋友吃飯，別只顧著認識新人。',
  正財: '跟家人的生活安排容易變成話題，可以每週打一通電話回家，聊聊近況。',
  七殺: '壓力大時容易對家人口氣差，下班回家前可以先散步十分鐘，再進門聊天。',
  正官: '主管或長輩的期待容易變多，可以約主管做一次一對一，把目標講清楚。',
  偏印: '這一年比較想獨處，可以傳訊息跟好朋友說一聲，固定每月約一次吃飯。',
  正印: '家裡長輩的照顧變多，可以週末回家吃頓飯，順便聊聊以前卡住的事。',
}

const LOVE_STAR: Record<FortuneKind, string> = {
  大運: '這幾年感情話題比較容易浮上檯面，有伴的話容易開始談比較長遠的安排。',
  流年: '這一年感情話題比較容易浮上來；有伴侶可以找個週末一起吃飯聊接下來的安排，單身的話朋友聚餐比較有機會認識新的人。',
}

const LOVE_NONE: Record<FortuneKind, string> = {
  大運: '這步大運本身看不出明顯的感情變化，維持平常的相處節奏，有事多講清楚就好。',
  流年: '流年本身看不出特定對象；有伴侶的話可以提前講好加班和週末休息時間，單身的話可以多參加朋友約的聚餐。',
}

const HEALTH: Record<FortuneKind, Record<FortuneTone, string>> = {
  大運: {
    favorable: '這幾年精神傾向比較好，可以趁這段時間養成固定運動的習慣。',
    neutral: '這幾年體力傾向平穩，維持規律作息和三餐定時就好。',
    pressure: '這幾年容易累積疲勞，可以留意睡眠和肩頸緊繃，每週至少排一天真正休息。',
  },
  流年: {
    favorable: '這一年體力傾向不錯，忙的時候也記得睡滿，通勤時少滑手機讓眼睛休息。',
    neutral: '這一年可以留意作息別亂掉，午休閉眼 15 分鐘，週末找一天早點睡。',
    pressure: '這一年容易加班或晚睡，可以留意眼睛疲勞和肩頸，通勤或午休時閉眼放空一下。',
  },
}

/** 大運與流年各用一套句庫：同一張命盤的大運卡與流年卡不會出現同一句結尾 */
export const HEALTH_EXTRA: Record<FortuneKind, { change: string; friction: string }> = {
  大運: {
    change: '這幾年生活節奏變動多，身體跟著緊繃；搬動重物、長途通勤前先暖身，睡前拉拉筋。',
    friction: '這幾年小摩擦容易累積成心累，胃口和睡眠先受影響；煩的時候先離開座位走一走。',
  },
  流年: {
    change: '這一年計畫容易臨時變動，行程一亂就容易漏掉休息；出遠門前把睡眠排進行程，回來隔天別排滿。',
    friction: '這一年人際上的小疙瘩容易悶在心裡，吃飯變快、淺眠；下班後找人聊聊或散步半小時再回家。',
  },
}

/** 日支被引動時，伴侶互動的白話感受 */
const SPOUSE_FEEL: Record<RelationType, string> = {
  stemCombo: '想法容易靠攏',
  stemClash: '想法容易各執一詞',
  sixCombo: '互動比較有溫度',
  halfTrine: '比較能一起推動事情',
  trine: '比較能一起推動事情',
  clash: '生活步調容易被打亂，需要重新磨合',
  harm: '容易有小誤會，話多說清楚一點',
  punish: '說話容易比較衝、互相要求',
}

/** 單人版的關係白話（流年合盤的文案是寫給兩個人的，這裡另寫） */
const RELATION_PLAIN: Record<RelationType, string> = {
  stemCombo: '容易被人事牽引，合作協調較順，但也可能因為人情而分心。',
  stemClash: '原本的想法容易被挑戰，保留彈性比硬撐好。',
  sixCombo: '帶來牽絆和連結，人際互動變多。',
  halfTrine: '同方向的力量被帶動，適合推進手上的計畫。',
  trine: '形成完整的助力，適合完成比較大的目標。',
  clash: '代表變動和調整，例如搬家、換工作或作息改變，也可能是轉機。',
  harm: '小摩擦和誤會變多，事情多確認一次。',
  punish: '拉扯感和壓力比較明顯，說清楚界線、放慢步調。',
}

const AREA: Record<PillarKey, { 干: string; 支: string }> = {
  year: { 干: '家族與大環境', 支: '家族與大環境' },
  month: { 干: '工作環境、父母與作息', 支: '工作環境、父母與作息' },
  day: { 干: '你自己（日主）', 支: '自己與伴侶（夫妻宮）' },
  time: { 干: '子女、晚輩與長期計畫', 支: '子女、晚輩與長期計畫' },
}
const POS: Record<PillarKey, string> = { year: '年', month: '月', day: '日', time: '時' }

/** 依柱位決定權重：日、月柱沿用流年合盤的權重，年、時柱只描述不計分 */
const weightOf = (key: PillarKey, part: '干' | '支', type: RelationType): number => {
  const table =
    part === '干'
      ? key === 'day' ? TW.dayStem : key === 'month' ? TW.monthStem : null
      : key === 'day' ? TW.dayBranch : key === 'month' ? TW.monthBranch : null
  return table?.[type] ?? 0
}

interface RawHit {
  key: PillarKey
  part: '干' | '支'
  type: RelationType
  label: string
  points: number
}

function collectHits(chart: Chart, gan: string, zhi: string): RawHit[] {
  const out: RawHit[] = []
  for (const pl of chart.pillars) {
    for (const r of stemRelations(gan, pl.gan))
      out.push({ key: pl.key, part: '干', type: r.type, label: r.label, points: weightOf(pl.key, '干', r.type) })
    // 年、時柱不計分，只借日支表排出主項，讓「寅申沖（兼刑）」的寫法與日、月柱一致
    const scored = pl.key === 'day' || pl.key === 'month'
    const m = mergeRelations(branchRelations(zhi, pl.zhi), (r) =>
      scored ? weightOf(pl.key, '支', r.type) : (TW.dayBranch[r.type] ?? 0) * 1e-3,
    )
    if (m) out.push({ key: pl.key, part: '支', type: m.relation.type, label: m.relation.label, points: scored ? m.points : 0 })
  }
  return out
}

/** 同一組干支（同 label）只講一次，柱位合併列出 */
function groupHits(hits: RawHit[]): FortuneRelation[] {
  const byLabel = new Map<string, RawHit[]>()
  for (const h of hits) byLabel.set(h.label, [...(byLabel.get(h.label) ?? []), h])
  return [...byLabel.values()].map((hs) => {
    const areas = [...new Set(hs.map((h) => AREA[h.key][h.part]))]
    return {
      type: hs[0].type,
      label: hs[0].label,
      where: hs.map((h) => `${POS[h.key]}${h.part}`).join('、'),
      text: `牽動${areas.join('、')}：${RELATION_PLAIN[hs[0].type]}`,
    }
  })
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** 大運重地支，地支喜忌權重較高 */
const ZHI_FAVOR_WEIGHT: Record<FortuneKind, number> = { 大運: 1.5, 流年: 1 }
const TONE_LINE = { favorable: 1, pressure: -1 } as const

export function explainFortune(chart: Chart, ganZhi: string, kind: FortuneKind): FortuneReading {
  const [gan, zhi] = [...ganZhi]
  if (!GAN_WUXING[gan] || !ZHI_WUXING[zhi]) throw new Error(`干支格式錯誤：${ganZhi}`)
  const st = analyzeStrength(chart)
  const dm = chart.dayMaster
  const ganTenGod = tenGod(dm, gan) as TenGodName
  const zhiTenGod = tenGod(dm, HIDDEN[zhi][0]) as TenGodName
  const favor = {
    gan: { element: GAN_WUXING[gan], role: st.roles[GAN_WUXING[gan]] },
    zhi: { element: ZHI_WUXING[zhi], role: st.roles[ZHI_WUXING[zhi]] },
  }
  const hits = collectHits(chart, gan, zhi)
  const favorScore = TW.favor[favor.gan.role] + TW.favor[favor.zhi.role] * ZHI_FAVOR_WEIGHT[kind]
  // 刑沖合害只當輔助，喜忌為主
  const score = r1(favorScore + hits.reduce((s, h) => s + h.points, 0) * 0.5)
  const tone: FortuneTone = score >= TONE_LINE.favorable ? 'favorable' : score <= TONE_LINE.pressure ? 'pressure' : 'neutral'

  const period = kind === '大運' ? '這十年' : '這一年'
  const zhiGroup = groupFor(st.dayMasterWuXing, ZHI_WUXING[zhi])
  const ganGroup = groupFor(st.dayMasterWuXing, GAN_WUXING[gan])
  const zhiLine =
    zhiGroup === ganGroup
      ? `干支同屬${ganGroup}，這股氣特別明顯。`
      : `地支${zhi}是「${zhiTenGod}」，日常裡${ZHI_FEEL[zhiGroup]}。`
  // 大運先講日主個性；流年接在大運之後看，只點出日主，避免同一句話重複
  const opener = kind === '大運' ? `${DAY_MASTER_PERSONA[dm]}。大運` : `對${dm}${st.dayMasterWuXing}日主來說，流年`
  const scene = `${opener}天干${gan}是「${ganTenGod}」：${period}${SCENE[ganTenGod]}${zhiLine}`

  const favorPart =
    favor.gan.element === favor.zhi.element
      ? `干支都屬${favor.gan.element}，是你的${favor.gan.role}`
      : `天干${gan}屬${favor.gan.element}是你的${favor.gan.role}，地支${zhi}屬${favor.zhi.element}是${favor.zhi.role}`
  const outlookTail = {
    favorable: '做事比較順手，適合主動推進、把握機會。',
    neutral: '助力和阻力互見，關鍵在自己怎麼安排。',
    pressure: '壓力感會比較明顯；不代表會出事，而是要多留餘裕、避免硬碰硬。',
  }[tone]
  const outlook = `${period}整體偏「${FORTUNE_TONE_LABEL[tone]}」：${favorPart}（你的用神是${st.yong}、忌神是${st.ji}），${outlookTail}`

  const relations = groupHits(hits)

  const loveStar = chart.input.gender === 'male' ? ['正財', '偏財'] : ['正官', '七殺']
  const spouse = relations.find((r) => r.where.split('、').includes('日支'))
  const hasLoveStar = loveStar.includes(ganTenGod)
  const spouseLine = spouse
    ? kind === '流年'
      ? `跟伴侶之間${SPOUSE_FEEL[spouse.type]}，可以每週固定留一個晚上一起吃飯或散步，把話說開。`
      : `這幾年跟伴侶之間${SPOUSE_FEEL[spouse.type]}，生活安排可以多商量。`
    : ''
  const love = hasLoveStar || spouse ? [hasLoveStar ? LOVE_STAR[kind] : '', spouseLine].join('') : LOVE_NONE[kind]

  const types = new Set(relations.map((r) => r.type))
  const healthExtra =
    types.has('clash') || types.has('stemClash') ? HEALTH_EXTRA[kind].change : types.has('punish') || types.has('harm') ? HEALTH_EXTRA[kind].friction : ''

  const headline = `${period}${HEAD[ganTenGod]}${HEAD_TONE[tone]}。`
  const domains: FortuneDomains = {
    work: WORK[ganTenGod] + WORK_TONE[kind][tone],
    people: kind === '流年' ? PEOPLE_LN[ganTenGod] : PEOPLE_DY[ganTenGod],
    love,
    health: HEALTH[kind][tone] + healthExtra,
  }
  const money = MONEY[ganTenGod] + MONEY_TONE[kind][tone]

  return {
    kind,
    ganZhi,
    ganTenGod,
    zhiTenGod,
    favor,
    tone,
    toneLabel: FORTUNE_TONE_LABEL[tone],
    score,
    scene,
    outlook,
    relations,
    headline,
    domains,
    money,
    disclaimer: FORTUNE_DISCLAIMER,
  }
}
