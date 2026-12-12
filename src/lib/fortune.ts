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

export const FORTUNE_DISCLAIMER = '※ 特殊格局（從格、專旺、化氣格）需人工判讀，這裡只用扶抑＋簡化調候。'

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
  tips: { work: string; relation: string; rhythm: string }
  disclaimer: string
}

const DAY_MASTER_PERSONA: Record<string, string> = {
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

const WORK: Record<TenGodName, string> = {
  比肩: '適合獨立負責一塊、建立自己的做法；跟同事的分工先講清楚。',
  劫財: '合作案先談好分潤和權責，不要只靠口頭；錢的往來留紀錄。',
  食神: '把專長做成作品或服務，品質比速度重要。',
  傷官: '提案和創新有表現空間，但對上溝通先給台階，別在公開場合硬槓。',
  偏財: '可以拓展客源、試新業務，但同時開太多線容易收不回來。',
  正財: '把收入結構和預算整理好，穩穩累積比衝刺划算。',
  七殺: '高標準的任務先排優先順序；能推掉的就推掉，留體力打重要的仗。',
  正官: '適合爭取職位、考核或升遷，照流程走最省事。',
  偏印: '適合進修、研究或換個角度解題；做決定前找人對焦，免得鑽牛角尖。',
  正印: '適合學習、考證照、找導師；有人願意幫忙時，大方接受。',
}

const WORK_TONE: Record<FortuneTone, string> = {
  favorable: '時機站在你這邊，可以主動一點。',
  neutral: '',
  pressure: '這段時間守成優先，大轉換多評估一下。',
}

const RELATION: Record<TenGodName, string> = {
  比肩: '朋友圈活躍，但兩個人都想作主時容易僵住，記得給對方空間。',
  劫財: '人情和金錢容易混在一起，借錢、合資要謹慎。',
  食神: '相處放鬆有生活感，適合多安排一起吃飯、出遊。',
  傷官: '說話容易太直，提醒自己先聽完再回。',
  偏財: '社交邀約變多，新認識的人不少；有伴的話，記得留時間給對方。',
  正財: '重視承諾和生活安排，關心的時候別變成管東管西。',
  七殺: '壓力大時容易把情緒帶回家，累了就直說，不要用冷戰代替溝通。',
  正官: '關係容易往穩定、承諾的方向走，但別太在意別人的眼光。',
  偏印: '會比較想一個人靜一靜，跟親近的人說一聲，免得被誤會是疏遠。',
  正印: '長輩、家人的照顧變多，也適合修補以前卡住的關係。',
}

/** 日支（夫妻宮）被引動時，伴侶互動的感受 */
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

const RHYTHM: Record<FortuneTone, string> = {
  favorable: '節奏可以往前推，重要的事排前面做；順的時候也記得存點體力和存款。',
  neutral: '維持穩定的作息和小目標，一步一步來，比一次大改更有效。',
  pressure: '刻意留白：行程不要排滿，睡眠和運動放第一位，重大決定多睡一晚再說。',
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
  const relationTip = [
    RELATION[ganTenGod],
    loveStar.includes(ganTenGod) ? '對你來說這也是感情星透出，感情議題比較容易浮上檯面。' : '',
    spouse ? `日支（夫妻宮）逢${spouse.label}，伴侶之間${SPOUSE_FEEL[spouse.type]}。` : '',
  ].join('')

  const types = new Set(relations.map((r) => r.type))
  const rhythmTip = [
    RHYTHM[tone],
    types.has('clash') || types.has('stemClash') ? '有沖代表變動，搬家、換工作這類計畫可以提早準備，給自己緩衝。' : '',
    types.has('punish') || types.has('harm') ? '有刑害時小事容易卡住，文件、合約和約定多看一次。' : '',
  ].join('')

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
    tips: { work: WORK[ganTenGod] + WORK_TONE[tone], relation: relationTip, rhythm: rhythmTip },
    disclaimer: FORTUNE_DISCLAIMER,
  }
}
