import { PILLAR_LABEL, fmtLocal, pillarString, type Chart } from './bazi'
import { monthAdvice, personYearText, yearRhythm } from './explanations'
import { TONE_LABEL, analyzePairYear, liuYueTitle } from './liunian'
import { ELEMENT_WEIGHT_NOTE, SCORE_DISCLAIMER, STRENGTH_DISCLAIMER, WU_XING } from './rules'
import { analyzeStrength, strengthSummary } from './strength'
import type { GroupResult, PairResult, PersonRef } from './synastry'

const pct = (n: number) => `${Math.round(n * 100)}%`

function chartBlock(p: PersonRef, gender: string): string {
  const c: Chart = p.chart
  const lines: string[] = []
  lines.push(`### ${p.name}（${gender}）`)
  lines.push(`- 陽曆出生：${c.input.date} ${c.hasTime ? c.input.time : '（時辰不明）'}`)
  if (c.trueSolar) lines.push(`- 真太陽時：${fmtLocal(c.trueSolar.solar)}（修正 ${c.trueSolar.totalMinutes.toFixed(1)} 分）`)
  lines.push(`- 子時派別：${c.input.ziMode === 'late23' ? '23:00 換日' : '00:00 換日'}`)
  lines.push(`- 四柱：${pillarString(c)}`)
  lines.push(`- 日主：${c.dayMaster}（${c.dayMasterWuXing}）`)
  lines.push('')
  lines.push('| 柱 | 天干（十神） | 地支 | 藏干（十神） | 納音 |')
  lines.push('|---|---|---|---|---|')
  for (const pl of c.pillars) {
    const hid = pl.hiddenGan.map((g, i) => `${g}${pl.hiddenTenGod[i]}`).join('、')
    lines.push(`| ${PILLAR_LABEL[pl.key]} | ${pl.gan}（${pl.ganTenGod}） | ${pl.zhi} | ${hid} | ${pl.naYin} |`)
  }
  if (!c.hasTime) lines.push('| 時柱 | 不明 | 不明 | — | — |')
  lines.push('')
  lines.push(`- 五行占比：${WU_XING.map((k) => `${k} ${pct(c.shares[k])}`).join('、')}`)
  if (c.weak.length) lines.push(`- 偏弱：${c.weak.join('、')}`)
  if (c.strong.length) lines.push(`- 偏旺：${c.strong.join('、')}`)
  const st = analyzeStrength(c)
  lines.push(`- 自動喜用神（規則推算）：${strengthSummary(st)}`)
  for (const step of st.steps) lines.push(`  - ${step.title}：${step.detail}`)
  for (const n of st.notes) lines.push(`  - 註：${n}`)
  const yun = c.yun
  lines.push(
    `- 大運：${yun.forward ? '順行' : '逆行'}，約 ${yun.startYear} 年 ${yun.startMonth} 個月後起運（${yun.startSolar}）${yun.approximate ? '，時辰不明為估算' : ''}`,
  )
  lines.push(`- 大運序列：${yun.daYun.slice(0, 8).map((d) => `${d.ganZhi}(${d.startAge}歲)`).join(' → ')}`)
  if (yun.current) lines.push(`- 目前大運：${yun.current.ganZhi}（${yun.current.startYear}–${yun.current.endYear}）`)
  return lines.join('\n')
}

const genderText = (c: Chart) => (c.input.gender === 'male' ? '男' : '女')

function pairBlock(r: PairResult): string {
  const lines: string[] = []
  lines.push(`### ${r.a.name} × ${r.b.name}：參考契合度 ${r.score} / 100`)
  lines.push(`- 日主互看：${r.dayMaster.ab.from}看${r.dayMaster.ab.to}為「${r.dayMaster.ab.tenGod}」；${r.dayMaster.ba.from}看${r.dayMaster.ba.to}為「${r.dayMaster.ba.tenGod}」`)
  lines.push(`- 日支（夫妻宮）：${r.spouseNotes.join('；')}`)
  if (r.complements.length)
    lines.push(`- 五行互補：${r.complements.map((c) => `${c.giver} 補 ${c.receiver} 的${c.element}`).join('、')}`)
  if (r.favorMatches.length)
    lines.push(`- 喜用神互補：${r.favorMatches.map((m) => `${m.giver} 命局旺${m.element}，${m.role === '忌神' ? `是 ${m.receiver} 的忌神` : `補 ${m.receiver} 的${m.role}`}`).join('；')}`)
  lines.push(`- 分數明細（基準 ${r.baseline}）：`)
  for (const it of r.items) lines.push(`  - ${it.text}`)
  return lines.join('\n')
}

const INSTRUCTIONS = `請以溫和、具體、不宿命論的方式解讀，避免絕對化的吉凶斷語；若資料不足（例如時辰不明）請說明限制。`
const STRENGTH_NOTE = `注意：${STRENGTH_DISCLAIMER}；請以你的專業判斷覆核命盤中的「自動喜用神」，若看法不同請說明理由。`

/** 雙人流年與流月重點 */
export function yearBlock(r: PairResult, year: number): string {
  const y = analyzePairYear(r.a, r.b, year)
  const lines = [`## ${year} ${y.gz.ganZhi}年 流年合盤（整體節奏：${TONE_LABEL[y.tone]}）`]
  for (const p of [y.a, y.b]) {
    const t = personYearText(p, y.gz.gan)
    lines.push(`- ${p.name}：${t.theme}${t.favor}`)
    for (const h of p.hits) lines.push(`  - ${h.text}${h.focus ? `（${h.focus}）` : ''}`)
  }
  lines.push('', `### ${year} 年相處節奏提醒（規則摘要）`)
  for (const l of yearRhythm(y)) lines.push(`- ${l}`)
  lines.push('', '### 流月（節氣月，北京時間交節）')
  for (const m of y.months) {
    const mark = m.tone === 'steady' ? '' : `【${TONE_LABEL[m.tone]}】`
    lines.push(`- ${liuYueTitle(m)}・${m.jie}起 ${mark}${m.tone === 'steady' ? '' : monthAdvice(m)}`.trimEnd())
  }
  return lines.join('\n')
}

export function buildSinglePrompt(p: PersonRef): string {
  return [
    '# 八字命盤解讀請求',
    '',
    '你是一位熟悉子平八字的命理老師。請根據以下排盤資料，說明此人的日主特質、五行強弱與喜用方向、十神結構反映的性格與處事風格，以及目前大運與流年的重點提醒。',
    INSTRUCTIONS,
    '',
    STRENGTH_NOTE,
    '',
    '## 命盤',
    chartBlock(p, genderText(p.chart)),
    '',
    `> 五行權重：${ELEMENT_WEIGHT_NOTE.join('；')}`,
  ].join('\n')
}

export function buildPairPrompt(r: PairResult, year?: number): string {
  return [
    '# 八字合盤解讀請求',
    '',
    `你是一位熟悉子平八字的命理老師。請根據兩人命盤與干支互動，分析相處模式、彼此的吸引與摩擦點、溝通建議。`,
    INSTRUCTIONS,
    `注意：下方「參考契合度」${SCORE_DISCLAIMER}，請勿把它當作結論。`,
    STRENGTH_NOTE,
    year ? `也請針對 ${year} 年的流年與流月，給兩人具體的相處節奏建議。` : '',
    '',
    '## 個人命盤',
    chartBlock(r.a, genderText(r.a.chart)),
    '',
    chartBlock(r.b, genderText(r.b.chart)),
    '',
    '## 兩人互動',
    pairBlock(r),
    ...(year ? ['', yearBlock(r, year)] : []),
  ].join('\n')
}

export function buildGroupPrompt(g: GroupResult): string {
  const lines = [
    '# 多人八字群組解讀請求',
    '',
    `你是一位熟悉子平八字的命理老師。以下是 ${g.members.length} 人的命盤、兩兩干支互動與群組五行。請分析群組整體氣場、各人適合的角色、容易合作與需要磨合的組合，並給出具體相處建議。`,
    INSTRUCTIONS,
    `注意：「參考契合度」${SCORE_DISCLAIMER}；角色標籤為趣味參考。`,
    STRENGTH_NOTE,
    '',
    '## 個人命盤',
    ...g.members.flatMap((m) => [chartBlock(m, genderText(m.chart)), '']),
    '## 群組五行（每人占比平均）',
    WU_XING.map((k) => `- ${k}：${pct(g.groupShares[k])}`).join('\n'),
    g.missing.length ? `- 群組偏弱：${g.missing.join('、')}` : '- 群組五行無明顯缺項',
    ...g.flows.map(
      (f) => `- ${f.element}：${f.receivers.join('、')} 偏弱；${f.givers.length ? `可由 ${f.givers.join('、')} 補足` : '群組內無人偏旺'}`,
    ),
    '',
    '## 群組角色（趣味參考）',
    ...g.roles.map((r) => `- ${r.name}：${r.role}（${r.desc}）`),
    '',
    `## 兩兩互動（平均參考契合度 ${g.average}）`,
    ...g.pairs.flatMap((p) => [pairBlock(p), '']),
  ]
  return lines.join('\n')
}
