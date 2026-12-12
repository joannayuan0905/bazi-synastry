// 用法：npx tsx scripts/calibrate.ts [組數]
// 以固定種子產生隨機出生資料，兩兩合盤，輸出參考契合度分布與各類別觸發率，用來校準 rules.ts 權重。
import { randomCharts, scoreStats } from '../tests/calibration'

const n = Number(process.argv[2] ?? 120)
const charts = randomCharts(n, 20260101)
const s = scoreStats(charts)
console.log(`人數 ${n}、配對 ${s.scores.length}`)
console.log(`平均 ${s.mean.toFixed(1)}、標準差 ${s.sd.toFixed(1)}、P5 ${s.p5}、P25 ${s.p25}、P50 ${s.p50}、P75 ${s.p75}、P95 ${s.p95}`)
console.log(`50–80 分占比 ${(s.within50to80 * 100).toFixed(1)}%`)
for (const [cat, r] of Object.entries(s.categoryRate).sort((a, b) => b[1] - a[1])) console.log(`  ${cat}：${(r * 100).toFixed(1)}%`)
