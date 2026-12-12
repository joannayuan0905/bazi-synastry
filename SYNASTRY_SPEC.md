# 合盤改版規格：本命性格 × 關係視角 × 五行共鳴分佈圖 × UI 修正

## 0. 文件資訊

| 項目 | 內容 |
|---|---|
| 版本 | **v1.2.1** |
| 日期 | 2026-12-12 |
| 基準 | `feat/prototype 63a7bca` |
| 狀態 | **部分定案**：關係視角 4 種已由喬安那確認（§3）；§6.3 三項仍待拍板。全部拍板後交 Tibo 動工 |
| 審查閘門 | **✅ 已通過 §7 強制對抗式審查閘門（正向／逆向／破壞式三流程，v1.2）**：5 大改動的風險皆已標【緩解措施】或【已接受風險】；Tibo 依 §7 寫防呆，Eva（QA）依 §7 測項編號跑對抗測試 |

### 0.0 v1.2.1 變更紀錄（相對 v1.2，喬安那 2026-12-12 拍板）

| # | 變更 | 章節 |
|---|---|---|
| 1 | **個人命盤區塊順序改版（覆蓋 v1.1「本命性格在四柱之前」）**：第一屏放「四柱｜五行分布」，接著「本命性格與天生格局」，再來喜用神／忌神，最後大運流年 | §2.1、AC-09(1) |
| 2 | 喜用神卡片新增「喜用神／忌神的後天生活對應」4 面向（工作與產業、合作夥伴、人際與伴侶、日常環境），只寫後天可調整的選擇 | §2.1 |
| 3 | 時辰不明的命盤不顯示身強弱分數（Eva O-5） | §2.1 |

### 0.1 v1.2 變更紀錄（相對 v1.1）

| # | 變更 | 章節 |
|---|---|---|
| 1 | **新增**「強制對抗式審查閘門（Hard Gate）」：正向／逆向／破壞式三流程，共 13 條風險，每條附【緩解措施】或【已接受風險】與測項編號 | §7（新章） |
| 2 | 驗收表新增 AC-11：§7 閘門測項全數通過才算完成 | §6.4 |
| 3 | **新增**交接備忘（給 Tibo／Eva） | §8（新章） |
| 4 | **QA 決議（喬安那 2026-12-12 拍板）**：(1) RV-4 匯入 JSON 改為「依檔案順序還原」，覆蓋 UI-1 舊規則「已存在 id 保留原位」；(2) HP-2 程式不改，測項改用五行均衡命盤（1976-02-18 14:30），同生日但五行偏缺顯示「共同盲區」屬預期；(3) 新增 DS-7「兩分頁互相覆寫」為【已接受風險】 | §5 UI-1、§7 HP-2／RV-4／DS-7 |
| 撰寫依據 | 只讀檢查 `src/lib/`（synastry、relations、strength、bazi、rules、explanations、favorGuide、fortune、blind、idb、people）與 `SingleView.tsx`、`StrengthCard.tsx`、`YunPanel.tsx`、`LiuNianPanel.tsx`、`PairView.tsx`、`PairDetail.tsx`、`BlindPage.tsx`、`charts.tsx`、`shared.tsx`、`App.tsx`、`index.css`、`DESIGN.md` |

### 0.2 v1.1 變更紀錄（相對 v1.0）

| # | 變更 | 章節 |
|---|---|---|
| 1 | **新增**個人命盤最前面的「本命性格與天生格局」區塊（3 個固定子區塊＋示意範例） | §2（新章） |
| 2 | **新增** UI-3：大運／流年干支文字全面套用五行配色，與四柱、十神共用同一套色票 | §5 UI-3 |
| 3 | 關係視角 **定案 4 種**：伴侶／工作同事／生意合夥／家人朋友；頁籤文字同步改 | §3.1、§3.5 |
| 4 | 合盤「五行互補比例」改為與盲測共鳴卡共用的「五行共鳴分佈圖」（雙人疊圖雷達＋互補長條＋白話解讀） | §4.2 |
| 5 | In／Out、驗收表補上對應條目（AC-04 改寫、新增 AC-09、AC-10）；章節重新編號 | §6 |

### 0.3 既有原則（本規格全部沿用）

1. 保留命理專有名詞（喜用神／忌神／十神／刑沖合害／日主／月令／格局），旁邊緊接白話。
2. 四柱上的十神、天干、地支、藏干、納音全部照常顯示、不收合；只收合「推導步驟」與「明細／命理依據」。
3. 天干五合、地支六合一律只寫「合」（例：甲己合、卯戌合）。不寫「合」字後面接「化」字的那個詞。
4. 介面文案不放資料保護類的技術術語。
5. 不硬判從格、專旺等特殊格局：引擎只做扶抑＋簡化調候，遇到極旺／極弱只提示「需人工判讀」。
6. 所有解讀都是純規則：零 LLM、不呼叫網路、可單元測試。

**不動的地方**：`analyzePair`、`analyzeStrength`、所有計分權重、`ENGINE_VERSION`（維持 2）。這次只在現有結果上**加一層解讀**，分數不變、舊報告不需要重算。

---

## 1. 為什麼人跟人要合盤（PM 核心洞察）

**大家來合盤，其實是想問一個具體的關係問題**：「我跟他在一起會不會常吵？」「這個同事我該讓他主導還是我主導？」「跟這個朋友合開店會不會翻臉？」

**現在看起來模糊，真正的原因是：沒有先問「你們是什麼關係」。**
- `analyzePair()` 不管是伴侶、同事、合夥人還是親友，都給出同一個「參考契合度」分數，加上同一套三句摘要（`pairTakeaways()`：亮點／卡關／建議）。
- 文案庫（`explanations.ts` 的 `DAY_MASTER_EXPLANATIONS`、`RULE_EXPLANATIONS`）寫的是泛用句子，例如「關心容易變成管理」，套到同事、生意夥伴身上就變得不痛不癢。
- 同一條「日支卯酉沖」，對伴侶來說是「作息與生活步調會撞」，對同事來說幾乎沒影響（日支不是工作場域）；現在兩種關係看到的是同一句話。
- 結果：使用者先看到一個分數，接著要自己讀十幾條抽象規則，再自己翻譯成「所以我該怎麼做」。

**個人命盤也有同樣的問題**：`SingleView.tsx` 現在的順序是「四柱 → 五行分布 → 喜用神（`StrengthCard`）→ 大運（`YunPanel`）」。一般人連「我是什麼樣的人」都還沒看到，就先被丟「用神：木、忌神：水」和一排大運干支，看完滿頭問號。**本命性格才是大家最覺得「準」的第一屏鉤子**，要先講（見 §2）。

**改版原則：**
> **個人頁：先講「你是誰」→ 再講喜用神與大運。**
> **合盤頁：先選關係目的 → 給這種關係下最在乎的 4 個具體答案 → 命理依據收在下方。**

不新增任何計分規則，也不呼叫 LLM。所有答案全部從現有引擎的訊號推出來（見 §2.2、§3.3），每一句都能指回是哪一條干支或喜忌造成的。

---

## 2. 個人命盤：「本命性格與天生格局」區塊（v1.1 新增）

### 2.1 位置與版面

**位置（v1.2.1 改版，覆蓋 v1.1）**：`SingleView.tsx` 的人名標題列＋`Warnings` 之後，第一屏先放「四柱／五行分布」那一排，**本命性格緊接在後**，一定排在「喜用神」（`StrengthCard`）與「大運」（`YunPanel`）之前。

新順序（v1.2.1）：
```
人名 ・ 本人標記 ・ ChartMeta
Warnings
① 四柱 ｜ 五行分布       （第一屏；四柱 5 列全部照常顯示、不收合）
② 本命性格與天生格局
③ 喜用神／忌神（StrengthCard：白話總結 2–3 句＋行動清單＋後天生活對應 4 面向）
④ 大運／流年（YunPanel）
```
- 時辰不明（`hasTime === false`）：喜用神卡片與本命性格命理依據**不顯示身強弱分數**，改顯示「時辰不明，不顯示身強弱分數」；喜用神摘要與後天生活對應照舊加註「出生時辰不明，喜用神與做法僅供參考」。
- 後天生活對應（`favorGuide.ts` 的 `lifeGuide()`）：依用神（＋不同五行的喜神）列「多靠近」、依忌神列「少碰」，固定 4 面向：適合的工作與產業方向／適合共事的同事與合作夥伴／人際與伴侶相處的互補提示／日常環境與小選擇。只寫後天可以自己選擇與調整的事，不提父母或任何先天不可改變的條件；句子不得與本命性格、流年文字重複。

**新元件**：`src/components/PersonalityCard.tsx`，props 只吃 `chart: Chart`（分享連結／已存報告的暫時檢視一樣會顯示）。

**版面**（沿用「不要 AI 感卡片、不要膠囊」的視覺方向：一個 `Panel`，內部用語意化 `<section>`＋`<h3>`，以細分隔線區隔，不做三張浮起的小卡）：

```
┌ 本命性格與天生格局 ──────────────────────────────────────┐
│ 日主丙火・身弱 ｜ 月令正官格（癸水透年干） ｜ 主導十神：正官         │  ← 命理名詞列（干支字用五行色）
│ 白話：像冬天的太陽——對外溫暖明亮，心裡一直在確認自己有沒有做對。      │  ← 一句總結 hook（text-lg）
│ ───────────────────────────────────────────────── │
│ (a) 核心性格與行事風格 │ (b) 天生優勢與適合發展方向 │ (c) 需要避免的雷點 │
│  2–3 句              │  2–3 句                  │  2–3 句          │
│  ▸ 命理依據（收合）    │  ▸ 命理依據（收合）        │  ▸ 命理依據（收合）│
└─────────────────────────────────────────────────┘
```

- **桌機 1280**：3 個子區塊並排（`lg:grid-cols-3`，中間以 1px `border-divider` 直線分隔）。
- **手機 390×844**：1 欄上下堆疊，順序固定 (a)→(b)→(c)；第一屏至少看得到命理名詞列、白話總結與 (a) 的標題和第一句。
- 子區塊標題**固定文字**，不得改寫：「核心性格與行事風格」「天生優勢與適合發展方向」「需要避免的雷點與注意事項」。
- 命理名詞列中的天干、地支字用 `Glyph`（五行色）；十神名稱用 `TenGodTag`（純五行彩色文字、無底色，見 §5 UI-2）。
- 每個子區塊底下一個 `Fold`「命理依據」（預設收合），列出 `basis`：命理名詞＋白話。

### 2.2 推導規則（純規則、零 LLM）

**新增 `src/lib/personalityProfile.ts`**（純函式、不 import React、不呼叫網路、不 import `prompt.ts`）。輸入只用現有引擎結果：`Chart`（`pillars[].ganTenGod`／`hiddenGan`／`hiddenTenGod`、`dayMaster`、`dayMasterWuXing`、`shares`、`hasTime`）＋ `analyzeStrength(chart)`（`verdict`、`score`、`lean`、`extreme`、`monthStatus`、`groupOf`、`roles`、`yong`／`xi`／`ji`、`precision`）。

#### 2.2.1 四個基礎訊號

| 代號 | 訊號 | 取法 |
|---|---|---|
| P1 | 日主五行×陰陽×身強弱 | `chart.dayMaster`（天干）→ 陰陽：甲丙戊庚壬為陽、乙丁己辛癸為陰；`dayMasterWuXing`；`analyzeStrength().verdict`＋`lean`。標籤格式：「日主丙火・身弱」（中和時：「日主丙火・中和偏弱」） |
| P2 | 月令格局（正格） | 見 §2.2.2 `monthPattern()` |
| P3 | 十神佔比／主導十神 | 見 §2.2.3 `tenGodWeights()` |
| P4 | 命盤自帶刑沖害 | 原局四柱兩兩比對（年月、年日、年時、月日、月時、日時，共 6 組；時辰不明則只有 3 組），用現有 `stemRelations()`、`branchRelations()`＋`mergeRelations()`；**只取沖／刑／害**，合不進雷點 |

#### 2.2.2 月令格局 `monthPattern()`

以月支藏干（`pillars[1].hiddenGan`，依本氣→中氣→餘氣）判定，第一條命中即止：

1. 月支本氣的十神是**比肩** → 「建祿格」；是**劫財** → 「月刃格」。
2. 月支藏干依本氣→中氣→餘氣順序，第一個**透出在年干、月干或時干**者 → 「{該十神}格」，`source = '透干'`，記錄透在哪一柱。例：子月癸水透年干、日主丙 → 「正官格」。
3. 都沒透出 → 取本氣十神，「{十神}格」，`source = '本氣'`，顯示為「月令{十神}當令」。例：「食神當令」。

- 時辰不明（`hasTime === false`）時，時干不列入透干判斷，`notes` 加提醒。
- **只認正格**（十神格＋建祿＋月刃），不判定從格、專旺。若 `analyzeStrength().extreme` 為「極旺」或「極弱」，`notes` 加：「命盤五行極度集中，可能屬特殊格局，本工具不判定；以下依一般扶抑解讀，建議找命理師人工判讀。」區塊照常輸出。

#### 2.2.3 十神佔比 `tenGodWeights()`

- 權重與現有 `tenGodGroupCounts()`（`bazi.ts:490`）一致：年月時天干用 `ELEMENT_WEIGHTS.stem`，藏干依本氣／中氣／餘氣用 `branchMain`／`hiddenMiddle`／`hiddenResidual`；日干本身不計。
- 輸出每個十神（10 個）的權重與佔比，以及五大類（比劫／食傷／財／官殺／印）的佔比。
- **主導十神**：佔比最高的單一十神；平手時依「月令格局的十神 → 天干透出者 → `TEN_GODS` 順序」決定。
- **主導類別**：類別佔比 ≥ `PERSONALITY_RULES.dominantShare` 才稱「主導」；否則標「十神分佈平均」。
- **過旺類別**：類別佔比 ≥ `PERSONALITY_RULES.overloadShare` → 進雷點 (c)。

`rules.ts` 新增（依「權重與門檻集中在 rules.ts」的既有慣例）：
```ts
export const PERSONALITY_RULES = {
  /** 十神五大類佔比 ≥ 此值稱「主導」 */
  dominantShare: 0.30,
  /** 十神五大類佔比 ≥ 此值稱「過旺」，進入雷點 */
  overloadShare: 0.40,
  /** 每個子區塊最多幾句 */
  maxPoints: 3,
} as const
```

#### 2.2.4 三個子區塊各自的推導

| 子區塊 | 主句來源（第 1 句） | 補充（第 2–3 句） |
|---|---|---|
| (a) 核心性格與行事風格 | `DAY_MASTER_NATURE[日干]`（10 天干意象＋核心性格）＋ `STRENGTH_TONE[verdict]`（身強／中和／身弱的修飾） | `TEN_GOD_PERSONA[主導十神].trait`（行事風格）；身強弱 `precision === 'low'` 時句尾加「（時辰不明，僅供參考）」 |
| (b) 天生優勢與適合發展方向 | `TEN_GOD_PERSONA[月令格局十神].talent`＋`.fields`（適合的領域 3–5 個）；建祿格／月刃格用 `PATTERN_EXTRA` 專屬句 | 用神方向：`USE_GOD_DIRECTION[groupOf[yong]]`（例：用神為印 → 「進修、考證照、研究型工作是你的加速器」）＋ `FAVOR_GUIDE[yong]['工作節奏'].favorable` |
| (c) 需要避免的雷點與注意事項 | 依序取前 3 條：① 過旺類別 → `TEN_GOD_PERSONA[該類最重的十神].overload`；② 忌神 → 「忌神為{ji}（{groupOf[ji]}）」＋ `FAVOR_GUIDE[ji]['工作節奏'].unfavorable`；③ 原局沖／刑／害（月支、日支相關的優先）→ `NATAL_RELATION_TEXT[宮位組合][type]` | 都沒有時：「命盤沒有明顯過旺的十神，也沒有自帶沖刑害；注意事項主要是避開忌神{ji}的環境。」 |

**原局宮位白話**（P4 用）：年柱＝早年、原生家庭；月柱（月令）＝工作環境、做事節奏；日支＝夫妻宮、最親密的關係；時柱＝晚年、子女與下屬。例：「子午沖（月令×夫妻宮）：工作節奏和私生活容易互相拉扯。」

**新增 `src/lib/personalityCopy.ts`**（文案表，全部是常數，方便審稿與掃禁用詞）：
- `DAY_MASTER_NATURE`：10 列（甲＝參天大樹、乙＝花草藤蔓、丙＝太陽、丁＝燭火燈光、戊＝高山城牆、己＝田園沃土、庚＝刀劍礦石、辛＝珠寶首飾、壬＝江河大海、癸＝雨露雲霧），各含 `image`、`core`（核心性格 1 句）、`style`（行事風格 1 句）。
- `STRENGTH_TONE`：身強／中和偏強／中和偏弱／身弱 4 列。
- `TEN_GOD_PERSONA`：10 列，各含 `trait`、`talent`、`fields: string[]`、`overload`。
- `PATTERN_EXTRA`：建祿格、月刃格。
- `USE_GOD_DIRECTION`：5 列（比劫／食傷／財／官殺／印）。
- `NATAL_RELATION_TEXT`：宮位組合 × 沖／刑／害。
- 既有的 `TEN_GOD_MEANING`、`FAVOR_GUIDE`、`PUNISH_FLAVOR` 直接引用，不複製。

#### 2.2.5 介面型別

```ts
import type { Chart, PillarKey } from './bazi'
import type { StrengthResult, GodGroup } from './strength'
import type { Relation } from './relations'
import type { WuXing } from './rules'

export interface PatternInfo {
  name: string                 // 「正官格」「建祿格」「月刃格」
  tenGod: string               // 「正官」
  source: '透干' | '本氣' | '祿刃'
  stem: string                 // 取格的藏干，例「癸」
  revealedAt?: PillarKey       // 透在哪一柱
  label: string                // 「月令正官格（癸水透年干）」／「月令食神當令」
}

export interface TenGodWeight { tenGod: string; group: GodGroup; weight: number; share: number }

export interface ProfileBasis { term: string; plain: string }   // term 保留命理原詞

export interface ProfileSection {
  key: 'nature' | 'strengths' | 'pitfalls'
  title: '核心性格與行事風格' | '天生優勢與適合發展方向' | '需要避免的雷點與注意事項'
  points: string[]             // 1–3 句白話
  basis: ProfileBasis[]        // 至少 1 條
}

export interface PersonalityProfile {
  dayMasterLabel: string       // 「日主丙火・身弱」
  pattern: PatternInfo
  dominant: { tenGod: string; group: GodGroup; share: number } | null
  hook: string                 // 一句總結
  sections: [ProfileSection, ProfileSection, ProfileSection]   // 恆為 3 個，順序固定 a→b→c
  notes: string[]              // 時辰不明、極旺極弱提醒
}

export function monthPattern(c: Chart): PatternInfo
export function tenGodWeights(c: Chart): { byTenGod: TenGodWeight[]; byGroup: Record<GodGroup, number> }
export function natalRelations(c: Chart): { pillars: [PillarKey, PillarKey]; relation: Relation }[]   // 只回沖／刑／害
export function personalityProfile(c: Chart, s?: StrengthResult): PersonalityProfile                // s 省略時內部呼叫 analyzeStrength（有 WeakMap 快取）
```

### 2.3 示意卡片範例

> 以下為**示意**，用來讓喬安那確認語氣與資訊密度；實際句子由 §2.2 規則與 `personalityCopy.ts` 產生，分數以引擎計算為準。
> 示意命盤：**癸酉年・甲子月・丙戌日・己亥時**（約 1993-12-31 晚上 10 點；日主丙火；年干癸＝正官、月干甲＝偏印、時干己＝傷官；子藏癸＝正官、亥藏壬＝七殺；官殺合計約四成。干支為手推，Tibo 寫測試前以引擎實排確認）。

---

**本命性格與天生格局**

**日主丙火・身弱**｜**月令正官格**（子月癸水透年干）｜**主導十神：正官**（官殺類約 40%）

> 白話：你像冬天的太陽——對外溫暖明亮、讓人想靠近，心裡卻一直在確認自己有沒有做對。

**(a) 核心性格與行事風格**
- 丙火是太陽：熱情、直接、說話不拐彎，喜歡讓身邊的人都被照顧到。
- 身弱代表這份熱度需要被支持才燒得久：在外面你常是最有精神的那個，回到家卻一下就沒電。
- 主導十神正官：重承諾、守規矩，答應的事一定做到，也很在意別人怎麼評價你。

▸ 命理依據：日主丙火（陽火，太陽之象）｜身弱：生於子月，火在冬令失令｜正官佔比最高：守分寸、重名聲

**(b) 天生優勢與適合發展方向**
- 正官格：天生有分寸、有紀律，是大家放心交辦事情的人。適合有制度、有升遷路徑的舞台：公部門、大型企業管理、專案管理、法務合規、教育。
- 用神為木（印）：學習力是你的加速器——進修、考證照、做研究型或顧問型工作，最能把壓力轉成實力。
- 方向一句話：選「有規則可循、又能被看見」的位置。

▸ 命理依據：月令正官格：月支子中癸水透出年干｜用神：木（偏印、正印），喜神：火（比肩、劫財）｜月干甲木偏印：獨到見解與學習力

**(c) 需要避免的雷點與注意事項**
- 官殺過旺（約四成）：最大的雷是「把所有期待都扛上身」。同時被太多人管、接太多責任時，你最先熄火——拒絕不等於失職。
- 忌神為水（官殺）：避開長期高壓、被盯很緊、規則一直變的環境；這種地方待久了，自信會被慢慢磨掉。
- 酉戌害（年支×夫妻宮）：原生家庭的習慣和伴侶的期待容易互相拉扯，不是大吵，是小委屈慢慢累積——家裡的事和兩人的事分開談。

▸ 命理依據：官殺類佔比 ≥ 40%＝過旺｜忌神：水（正官、七殺）｜原局年支酉與日支戌六害

---

### 2.4 邊界情況

- **時辰不明**：時柱不列入十神佔比、透干判斷與原局刑沖；`notes` 顯示「時辰不明：格局與十神佔比只用年、月、日三柱，僅供參考」。
- **極旺／極弱**：見 §2.2.2 最後一點，只提示不判定。
- **十神分佈平均**（沒有類別 ≥ `dominantShare`）：(a) 第 3 句改用「十神分佈平均：做事不走極端，會依場合切換風格」，命名列顯示「十神分佈平均」取代「主導十神」。
- 同一張命盤每次產出必須完全相同（無隨機、無時間相依），方便快照測試。

---

## 3. 關係視角切換規格（4 種視角・**v1.1 喬安那已確認定案**）

### 3.1 視角與每個視角的 4 個問題

**定案的 4 種視角：伴侶／工作同事／生意合夥／家人朋友。** 頁籤文字即以下 4 個詞，不再加「夫妻」等副標。

| `LensId` | 頁籤文字 | 區塊 1 | 區塊 2 | 區塊 3 | 區塊 4 |
|---|---|---|---|---|---|
| `partner` | 伴侶 | 感情溫度 | 衝突引爆點 | 誰先退一步 | 長期相處建議 |
| `coworker` | 工作同事 | 誰規劃決策、誰執行推進 | 溝通節奏 | 踩雷點 | 協作建議 |
| `business` | 生意合夥 | 開創 vs 守成、資源分工 | 決策權與金錢風險 | 拆夥雷區 | 合夥制度建議 |
| `kin` | 家人朋友 | 相處鬆弛感 | 界線感（誰容易管太多） | 見面或共事頻率 | 一起做什麼最加分 |

### 3.2 UI 規格

**位置**：`PairView.tsx` 標題「A × B」下方、分數卡上方，放一排 segmented tabs（4 個等寬按鈕，用現有 `ui/tabs.tsx`，外觀用 `variant="default"` 的膠囊樣式，和下方「命盤合盤／流年合盤」的底線頁籤區分開）。

**預設視角**（純函式 `defaultLens(a: Person, b: Person): LensId`）：
1. 有一方是 `isSelf`：只看另一方的 `tags`；兩方都不是本人：看兩人 `tags` 的聯集。
2. 依序比對：含「伴侶」→ `partner`；含「同事」→ `coworker`；含「合夥」或「生意」（自訂標籤，用 includes 判斷）→ `business`；含「家人」或「朋友」→ `kin`。
3. 都沒有就用 `partner`。
4. 分享連結／已存報告的暫時檢視（`TempView`）一樣用 `temp.people` 的 tags 判斷。

**切換行為**：
- 切換**不重算八字、不重跑 `analyzePair`**：`pair` 仍是 `App.tsx` 現有的 `useMemo`，視角結果用 `useMemo(() => relationshipLens(pair, lens), [pair, lens])`。
- 視角狀態放在 `Dashboard`（和 `pairTab` 同一層）；換了一組人（`pair` 改變）時重設成 `defaultLens`。這版不存進 localStorage。
- 「流年合盤」頁籤不受視角影響（這版不做，見 §6.2 Out）。

**分數卡改法**（`ScoreHero`）：
- 原本的三句 `pairTakeaways()` 換成目前視角的 **4 個答案卡**（桌機 2×2，手機 1 欄）。
- 「參考契合度」數字保留，但縮成卡片右上角一行小字：「干支綜合分 72／100（不分關係）」。
- 每張卡：問題（小字灰）→ 答案（1–2 句，正文）→ 一句可以做的事（`tip`）→ `Fold`「命理依據」（預設收合，裡面列 `basis`：命理名詞＋白話）。

**手機 390×844**：4 個頁籤一排放得下（每個約 84px、`text-[13px]`），不換行、不橫向捲動；答案卡 1 欄。

### 3.3 四類訊號：從現有結果怎麼取

全部從 `PairResult`（`synastry.ts:78`）＋ `analyzeStrength()` 取。**註：程式裡沒有 `SynastryResult` 這個型別，實際名稱是 `PairResult`，本規格一律用 `PairResult`。**

| 代號 | 訊號 | 資料來源（真實欄位） | 取法 |
|---|---|---|---|
| S1 | 日主雙向十神 | `r.dayMaster.ab.tenGod`（A 看 B）、`r.dayMaster.ba.tenGod`（B 看 A） | 依 `TEN_GOD_GROUP`（`rules.ts:127`）歸成比劫／食傷／財／官殺／印，再歸成下表的 3 種結構 |
| S2 | 日主強弱對比 | `analyzeStrength(r.a.chart)`、`analyzeStrength(r.b.chart)` 的 `verdict`、`score`、`precision` | 有 WeakMap 快取，重複呼叫不花成本；`gap = |scoreA − scoreB|` |
| S3 | 喜用神／忌神互補 | `r.favorMatches`（`FavorMatch`：`element`、`giver`、`receiver`、`role`）、`r.complements`、`r.sharedLack` | `role` 為用神／喜神＝補到；忌神＝踩到。**黃金互補**＝同一組 `element + giver + receiver` 同時出現在 `complements` 和「用神／喜神」的 `favorMatches` |
| S4 | 去重後的刑沖合害 | `r.items` 中 `rule ∈ RELATION_TYPES` 的項目（`kind`：combo／clash／harm／punish）；位置用 `item.pillars`，相刑種類用 `item.detail`（`PunishKind`） | 同一對干支已由 `mergeRelations()` 去重。視角層再做一次：key = `rule + 宮位`，保留 `|points|` 最大的一條，其餘在依據裡寫「另有 n 處同類」 |

**S1 只有 3 種結構**（十神互看必定成對，這是規則本身的性質）：

| A 看 B | B 看 A | 結構 | 白話角色 |
|---|---|---|---|
| 比肩 | 比肩 | 平輩 `peer` | 同路人，各有堅持 |
| 劫財 | 劫財 | 平輩 `peer` | 戰友，也會較勁 |
| 食神／傷官 | 偏印／正印 | A 生 B `aGeneratesB` | A 是付出、表達的一方；B 是被照顧的一方 |
| 偏財／正財 | 七殺／正官 | A 剋 B `aControlsB` | A 是主導的一方；B 感受到規範或壓力 |
| （反向同理） | | `bGeneratesA`／`bControlsA` | |

**S4 宮位**（只認「同一柱對同一柱」，交叉柱位歸 `other`，只放在依據裡、不進答案主句）：

| `item.pillars` | 宮位 | 白話 |
|---|---|---|
| `['day','day']`（等同 `item.spouse === true`） | 日支夫妻宮／日干本人 | 最親密的日常相處 |
| `['month','month']` | 月支事業宮 | 工作環境、做事節奏 |
| `['year','year']` | 年支原生家庭 | 家庭背景、長輩、過去的習慣 |
| 其他 | `other` | — |

天干五合／相沖在任一柱出現，另外計為「溝通訊號」（工作同事視角的溝通節奏用得到）。

**整體氣氛 `tone`**：S4 所有去重項目的 `points` 加總，≥ +4 為 `harmony`、≤ −4 為 `tension`，其他為 `steady`。門檻放進 `rules.ts` 的新常數 `LENS_RULES`（見 §3.5）。

### 3.4 訊號 → 關係白話對照表

寫法約定：`{主導方}`／`{受規範方}`＝S1 剋結構的兩人；`{付出方}`／`{被照顧方}`＝S1 生結構的兩人；`{強方}`／`{弱方}`＝S2 中 `score` 較高／較低者（`gap ≥ 16` 才成立）；`{el}`＝五行；`{flavor}`＝`ELEMENT_FLAVOR[el]`。
範例句一律用「小安／阿哲」示意，**不是實際排盤結果**。

**每個區塊的取句規則**：由上往下比對，第一條命中的當「答案」主句，第二條命中的當補充（最多 2 句）；`tip` 取主句那一列。都沒命中就用該區塊最後一列「預設」。

#### 3.4.1 伴侶 `partner`

| 區塊 | 命中條件（由上往下） | 答案範例句 | tip 範例 |
|---|---|---|---|
| 感情溫度 | S4 夫妻宮有六合／半合 | 「日支卯戌合：生活習慣很有默契，很多事不用講對方就配合了。」 | 默契之外，每兩週把累積的小事說開一次。 |
| | S1 生結構 | 「小安是比較會照顧、表達的那一方；阿哲在小安身邊特別有安全感。」 | 阿哲記得回饋，別讓小安一直單向付出。 |
| | S1 正財↔正官 | 「小安把阿哲當成想長期經營的人，阿哲也願意守承諾。溫度穩定、偏務實。」 | 生活安排之外，固定排約會，不只談家務。 |
| | S1 偏財↔七殺 | 「吸引力強，但溫度忽冷忽熱：小安覺得阿哲很新鮮，阿哲卻常覺得被牽著走。」 | 重要的約定講到具體日期。 |
| | S1 比肩 | 「像好朋友式的感情，平等自在，但浪漫要刻意安排。」 | 每月一次「不是日常」的約會。 |
| | S1 劫財 | 「熱的時候很熱，冷戰也來得快，兩人都在意公平。」 | 吵完 24 小時內要有人先開口。 |
| | 補充：S3 用神被補 | 「阿哲很旺的火剛好是小安的用神：小安待在阿哲身邊比較容易回穩。」 | — |
| 衝突引爆點 | S4 夫妻宮六沖 | 「最容易吵的是生活步調：作息、做決定的快慢。」 | 重要安排提早三天講。 |
| | S4 夫妻宮相刑 | 依 `item.detail` 套 `PUNISH_FLAVOR`，例：「恃勢之刑：容易變成『誰說了算』的拉鋸。」 | 約好輪流主導，這次你決定、下次我決定。 |
| | S4 夫妻宮六害 | 「不是大吵，是『你怎麼沒想到我』的小委屈慢慢累積。」 | 有委屈當天講，不讓對方猜。 |
| | 日干相沖（`stemClash` 且 spouse） | 「出發點常常相反，吵架時各講各的。」 | 先確認兩人要的結果一樣，再談做法。 |
| | S3 忌神（`role === '忌神'`） | 「阿哲很旺的土是小安的忌神：阿哲習慣的『穩、慢、扛下來』，小安久了會覺得悶。」 | 小安把自己需要的恢復方式說清楚。 |
| | S1 含傷官／七殺／劫財 | 傷官：「小安一給建議，阿哲聽起來像挑剔。」七殺：「阿哲一覺得被管就會防衛。」劫財：「錢和主導權最容易計較。」 | 對應 `DAY_MASTER_EXPLANATIONS[十神].advice` |
| | 預設 | 「夫妻宮沒有明顯的沖刑害，小摩擦多半來自生活習慣不同。」 | — |
| 誰先退一步 | S2 `gap ≥ 16` | 「小安主見比較強（身強 68 分 vs 阿哲身弱 41 分），建議由小安先退一步：小安讓一步阿哲會很有感，反過來要阿哲硬撐只會更累。」 | 小安先說「我懂你的考量」再講自己的。 |
| | S1 剋結構 | 「小安看阿哲為正財，習慣主導安排；起衝突時由小安先放手，效果最好。」 | 小安多問一句「你想怎麼做？」 |
| | S1 生結構 | 「平常是小安在讓。吵架時換阿哲先回應，別讓小安一直讓。」 | 阿哲先開口。 |
| | 預設（平輩且強弱相近） | 「兩人強度相近，誰都不想先讓。約好輪流：這次你讓、下次我讓。」 | 約一個兩人都能喊的「暫停」暗號。 |
| 長期相處建議 | S3 黃金互補 | 「阿哲的火是小安的短板也是用神（★黃金互補）：把需要熱情、對外表達的事交給阿哲，小安會輕鬆很多。」 | 小安說出阿哲帶來的幫助。 |
| | 五行都偏旺（§4） | 用 `ELEMENT_OVERLOAD[el]`，例：「兩人都旺火：情緒會一起燒起來。」 | 約好吵架降溫規則：先離開 20 分鐘。 |
| | S4 `r.sharedLack` | 用 `ELEMENT_BLINDSPOT[el]`，例：「兩人都缺金：訂規則、做決斷沒人想出手。」 | 把這類事列出來，輪流負責。 |
| | 預設 | `DAY_MASTER_EXPLANATIONS[ab.tenGod].advice` | — |

#### 3.4.2 工作同事 `coworker`

日支夫妻宮在這個視角**不進主句**（只放依據），月支事業宮與天干訊號優先。

| 區塊 | 命中條件 | 答案範例句 | tip 範例 |
|---|---|---|---|
| 誰規劃決策、誰執行推進 | S1 剋結構 | 「小安適合定目標、訂驗收標準；阿哲拿到明確規格後推進最快。」（小安看阿哲為財、阿哲看小安為官殺） | 小安給規格時附完成標準，不要只給方向。 |
| | S1 生結構 | 「小安負責出點子、產出初稿；阿哲擅長整合、把關、補資源。」 | 小安先丟草稿，阿哲回饋時先說能用的部分。 |
| | S1 平輩＋S2 `gap ≥ 16` | 「兩人路線相近；阿哲（身強）適合扛進度和 deadline，小安（身弱）適合規劃和風險檢查。」 | — |
| | 預設（平輩、強弱相近） | 「能力路線很像，容易搶同一塊。分『範圍』不分『角色』：各自負責一塊。」 | 開工前寫下誰負責哪一塊。 |
| 溝通節奏 | 任一柱天干五合 | 「甲己合：一點就通，討論很快有結論。」 | 收斂前確認對方是真的同意，不只是順著你。 |
| | 任一柱天干相沖 | 「丙壬沖：出發點常常相反。」 | 開會先對齊目標，再談做法。 |
| | S4 月支六合／半合 | 「月支合：工作習慣合拍，交接很順。」 | — |
| | S4 月支六沖 | 「月支沖：一個想快、一個想穩，步調會撞。」 | 用書面排程對齊進度，不靠口頭。 |
| | S2 `gap ≥ 16` | 「小安講話快又直接，阿哲需要時間消化。」 | 重要的事用文字寫下來。 |
| | 預設 | 「溝通沒有明顯的合或沖，照一般節奏即可。」 | — |
| 踩雷點 | S4 月支相刑／六害 | 依刑的種類：無恩之刑→「功勞沒被看見」；恃勢之刑→「誰說了算」；六害→「小誤會累積」 | 週會上公開感謝對方的貢獻。 |
| | S1 劫財 | 「功勞、資源分配最容易計較。」 | 分工與掛名事先講清楚。 |
| | S1 傷官 | 「小安的建議在阿哲聽來像批評。」 | 先肯定一點，再提一個建議。 |
| | S1 七殺 | 「阿哲覺得被小安盯著，會下意識防衛。」 | 小安改問「卡在哪？」而不是「怎麼還沒好？」 |
| | S3 忌神 | 「小安的旺金是阿哲的忌神：小安的高標準會讓阿哲壓力倍增。」 | — |
| | 預設 | 「沒有明顯的工作雷區。」 | — |
| 協作建議 | S3 黃金互補／補短板 | 用 `ELEMENT_WORK_ROLE[el]`，例：「阿哲的土補小安：流程、落地、檢查清單交給阿哲。」 | — |
| | S4 `r.sharedLack` | 「兩人都缺水：研究、對外協調容易沒人做，指定一人負責或找第三人。」 | — |
| | 預設 | 依 S1 結構給一句分工建議 | — |

#### 3.4.3 生意合夥 `business`

| 區塊 | 命中條件 | 答案範例句 | tip 範例 |
|---|---|---|---|
| 開創 vs 守成、資源分工 | S2 一強一弱（`gap ≥ 16`） | 「阿哲（身強）適合開創：衝業績、跑客戶、對外談判；小安（身弱）適合守成：控成本、管現金、對內流程。」 | — |
| | S2 兩人都身強 | 「兩個都想衝，缺一個守門員。」 | 一定要外聘或指定財務控管的人。 |
| | S2 兩人都身弱 | 「兩人都偏穩，成長會慢。」 | 訂一個外部的成長目標（例：每季新客數）。 |
| | 補充：S3 補短板 | 「阿哲的木補小安：新業務開發交給阿哲。」（`ELEMENT_WORK_ROLE`） | — |
| 決策權與金錢風險 | S1 劫財 | 「劫財有『分財』的意思：金錢風險在你們之間最高。」 | 帳戶分開、每月對帳。 |
| | S1 剋結構 | 「小安習慣拍板、掌握資源；阿哲會感到被壓。」 | 寫一張「誰決定什麼」表，給阿哲在他的範圍內有否決權。 |
| | S1 比肩 | 「兩人平起平坐，五五分最容易僵持。」 | 事先約定僵持時由誰做最後決定（或找第三方）。 |
| | S1 生結構 | 「小安容易付出比較多卻沒算進去。」 | 每月記錄雙方投入的時間和資源。 |
| | S3 忌神 | 「小安的旺火是阿哲的忌神：小安的衝勁會放大阿哲的財務壓力。」 | 單筆超過一定金額要兩人都同意。 |
| 拆夥雷區 | S4 月支或年支六沖 | 「月支沖：做事方式根本不同，忙起來最容易爆。」／「年支沖：家庭背景與金錢觀差很多。」 | 先寫好退場條款。 |
| | S4 恃勢之刑（任一宮位） | 「最容易因為『誰說了算』拆夥。」 | 決策權寫進合約。 |
| | S4 無恩之刑 | 「最容易因為『我付出比較多』拆夥。」 | 貢獻要量化、定期看。 |
| | 日干相沖 | 「出發點相反，策略方向容易分歧。」 | 每季對一次長期方向。 |
| | 預設 | 「命盤上沒有明顯的拆夥訊號，風險主要在制度沒寫清楚。」 | — |
| 合夥制度建議 | 規則列表，依序最多取 3 條 | 平輩→「股權、分潤寫成書面，並約定僵持時怎麼決定」；剋結構→「做一張決策範圍表」；劫財或忌神→「大額支出兩人都同意」；`sharedLack` 含金或土→「外聘會計／法務」；含水→「找外部顧問或人脈」；含木→「找人負責新業務」；含火→「找人負責行銷」；拆夥雷區有命中→「先寫退場條款」 | — |

#### 3.4.4 家人朋友 `kin`

| 區塊 | 命中條件 | 答案範例句 | tip 範例 |
|---|---|---|---|
| 相處鬆弛感 | `tone === 'harmony'` 且 S1 為生或比肩 | 「在一起很放鬆，不說話也不尷尬。」 | — |
| | S1 偏財↔七殺 | 「阿哲在小安面前會不自覺地繃著。」 | 小安少用命令句。 |
| | `tone === 'tension'` | 「感情在，但待太久就容易累。」 | 見面時間短一點，品質高一點。 |
| | 預設 | 「相處自在，偶爾需要找共同話題。」 | — |
| 界線感（誰容易管太多） | S1 正財 | 「小安容易把關心變成管理。」 | 小安多問「你想怎麼做？」 |
| | S1 食神／傷官 | 「小安容易給太多建議、照顧過頭。」 | 對方沒問就先聽。 |
| | S1 比肩／劫財 | 「兩人都不想被管，界線清楚，但容易各過各的。」 | — |
| | S4 無禮之刑（任一宮位） | 「太熟了反而少了分寸。」 | 親近之中保留一點禮貌。 |
| | S4 年支沖刑害 | 「談到家裡長輩、過去的事最容易卡住。」 | 這類話題先約好時間再談。 |
| 見面或共事頻率 | `harmony` | 「每週見面也不膩，一起旅行也 OK。」 | — |
| | `steady` | 「兩三週見一次剛好。」 | — |
| | `tension` | 「少量、高品質最好：每月一次、兩三小時的聚會最舒服；旅行先從兩天一夜試。」 | — |
| | 補充：S4 月支沖 | 「不建議長期一起做事（例如家族事業、合辦活動）。」 | — |
| 一起做什麼最加分 | S3 黃金互補／補喜用 | 直接用現有 `FAVOR_GUIDE[el]['人際能量'].favorable`，例：「阿哲的木是小安的用神：約小安一起學新東西或散步。」 | — |
| | 預設 | 用兩人共同偏旺五行的 `FAVOR_GUIDE[el]['人際能量']` | — |

### 3.5 資料層切法

**新增 `src/lib/relationshipLens.ts`**（純函式、零 LLM、不 import React、不呼叫網路，可單元測試）：

```ts
import type { PairResult, FavorMatch, ScoreItem } from './synastry'
import type { Person } from './people'
import type { RelationType, PunishKind } from './relations'
import type { StrengthVerdict } from './strength'
import type { WuXing } from './rules'

export type LensId = 'partner' | 'coworker' | 'business' | 'kin'
export const LENS_IDS: LensId[] = ['partner', 'coworker', 'business', 'kin']
/** v1.1 定案文字 */
export const LENS_LABEL: Record<LensId, string> = { partner: '伴侶', coworker: '工作同事', business: '生意合夥', kin: '家人朋友' }

export type Palace = 'spouse' | 'career' | 'family' | 'other'

/** §3.3 四類訊號，給 UI 和測試共用 */
export interface PairSignals {
  dm: { structure: 'peer' | 'aGeneratesB' | 'bGeneratesA' | 'aControlsB' | 'bControlsA'; ab: string; ba: string }
  strength: { a: { verdict: StrengthVerdict; score: number; lowPrecision: boolean }; b: { /* 同上 */ }; gap: number; stronger: 'a' | 'b' | null }
  favor: { good: FavorMatch[]; ji: FavorMatch[]; golden: { element: WuXing; giver: string; receiver: string; role: '用神' | '喜神' }[] }
  relations: { palace: Palace; rule: RelationType; label: string; points: number; punish?: PunishKind; dupCount: number; item: ScoreItem }[]
  stemTalk: { combo: ScoreItem[]; clash: ScoreItem[] }
  tone: 'harmony' | 'steady' | 'tension'
}

export interface LensBasis {
  signal: 'dayMaster' | 'strength' | 'favor' | 'relation' | 'element'
  /** 命理名詞原樣保留，例：「日主互看：小安看阿哲為正財」「日支卯酉沖（夫妻宮）」「喜用互補：阿哲補小安的用神：火」 */
  term: string
  /** 白話，例：取 TEN_GOD_MEANING、RULE_EXPLANATIONS[rule].meaning */
  plain: string
}

export interface LensBlock {
  key: string          // 例 'partner.warmth'
  question: string     // 例「感情溫度」
  answer: string       // 1–2 句白話，含人名
  tip: string | null   // 一句可以做的事
  tone: 'good' | 'watch' | 'neutral'
  basis: LensBasis[]   // 命理依據（UI 預設收合）
}

export interface LensResult {
  lens: LensId
  blocks: LensBlock[]  // 恆為 4 個，順序同 §3.1
  notes: string[]      // 例：時辰不明提醒
}

export function pairSignals(r: PairResult): PairSignals
export function relationshipLens(r: PairResult, lens: LensId): LensResult
export function defaultLens(a: Pick<Person, 'tags' | 'isSelf'>, b: Pick<Person, 'tags' | 'isSelf'>): LensId
```

**新增 `src/lib/lensCopy.ts`**：§3.4 的所有句型模板，加上三張新的五行文案表（每張 5 列）：
- `ELEMENT_OVERLOAD`：兩人都偏旺時的提醒（例：火「情緒會一起燒起來」、土「都偏穩、偏固執，決定容易一起拖」）
- `ELEMENT_BLINDSPOT`：兩人都偏弱時的共同盲區（例：金「訂規則、做決斷沒人想出手」）
- `ELEMENT_WORK_ROLE`：木＝規劃新案與推進、火＝簡報與對外、土＝流程與落地、金＝審核與品質把關、水＝研究與溝通協調

現有的 `ELEMENT_FLAVOR`、`PUNISH_FLAVOR`、`DAY_MASTER_EXPLANATIONS`、`RULE_EXPLANATIONS`、`TEN_GOD_MEANING`、`FAVOR_GUIDE` 直接引用，不複製一份。

**`rules.ts` 新增**（依「權重與門檻集中在 rules.ts」的既有慣例）：
```ts
export const LENS_RULES = {
  /** 強弱分數差 ≥ 此值才判「一強一弱」（約等於 STRENGTH_THRESHOLDS 身強與身弱之間的距離） */
  strengthGap: 16,
  /** S4 去重後 points 加總 */
  toneHarmony: 4,
  toneTension: -4,
  /** 五行占比差 ≥ 此值，顯示「A 較多」（不計分） */
  elementDiff: 0.10,
} as const
```

**邊界情況**：
- 任一方 `chart.hasTime === false`：`notes` 加「{name}時辰不明：強弱與喜用神精度較低，『誰先退一步』『開創 vs 守成』僅供參考」。
- `FavorMatch.giver/receiver` 存的是名字；兩人同名時，顯示改成「{name}（A）／{name}（B）」，比對時用 `r.a`／`r.b` 的位置判斷，不用名字。
- 人物順序決定誰是 A、誰是 B（`App.tsx` 的 `refs` 依 `people` 陣列順序）。視角內容對 A／B 必須對稱：交換 A、B 後答案只有人名互換。

---

## 4. 五行互補 → 共用「五行共鳴分佈圖」

### 4.1 現在為什麼看不懂

位置：`PairDetail.tsx:199-209`（「五行互補」Panel）→ `charts.tsx:51-101` `ElementCompare`。
現行算法：`synastry.ts:183-195`，某五行一方占比 < 12%（`WEAK_SHARE`）**且**另一方 > 26%（`STRONG_SHARE`）才算互補；兩方都 < 12% 才算同缺。

問題：
1. **門檻很嚴，多數組合畫面上一個標記都沒有**，只剩 10 個百分比，沒有結論。
2. **百分比是「各自命盤內的占比」**，使用者會誤讀成兩人比大小的絕對量。
3. 側標說「朱紅箭頭」，實際畫的是 10px 灰字「補 →」（`charts.tsx:85`，`text-muted-foreground`），**說明和畫面對不上**。
4. **完全沒有和喜用神連起來**：喜用神對照放在另一個 Panel（`PairDetail.tsx:144-170`），看不出哪個互補是真的有用。
5. **「兩人都偏旺」沒有被偵測**（同質過載），兩人都偏弱只用灰色小字帶過（`PairDetail.tsx:208`）。
6. 放在頁面最底、跟分數明細並排，存在感低。
7. **（v1.1）和盲測共鳴卡是兩套不同的圖**：盲測頁（`BlindPage.tsx:217` 內部的 `Radar`＋共鳴長條）已經被喬安那認可為方案三，主畫面卻還在用左右鏡像長條，維護兩套、使用者看到的語言也不一致。

### 4.2 新的呈現：雙人合盤沿用盲測共鳴卡方案三（v1.1 改版）

**設計基準**：盲測共鳴卡方案三（`/workspace/bazi-synastry-mockups/blind-c-resonance.png`）。主畫面雙人合盤**改用同一組圖表元件**：

- **左：雙人疊圖五角雷達圖**——實線＝A、虛線＝B；五個頂點依木火土金水順時針，頂點文字用五行色。
- **右：木火土金水互補長條**——每列：五行字（五行色）＋狀態文字＋數值＋長條。
- **下方緊接白話解讀**：★黃金互補（誰補誰的哪個短板）、同質過載（兩人都偏旺）、共同盲區（兩人都偏弱）。

#### 4.2.1 共用元件（只維護一套圖表）

把 `BlindPage.tsx` 內部的 `Radar` 與共鳴長條抽到 `charts.tsx`，成為唯一的 `ResonanceChart`；`ElementCompare` 刪除（`PairDetail.tsx` 是唯一使用者）。`GroupView` 的 `ElementRadar`（群組平均）這版不動。

```ts
export interface ResonanceSeries {
  label: string                          // 圖例文字：盲測＝「你」／對方暱稱；合盤＝兩人姓名
  values: Record<WuXing, number>         // 已正規化 0–1
  dashed: boolean                        // A=false（實線）、B=true（虛線）
}
export interface ResonanceBarRow {
  element: WuXing
  status: string                         // 盲測：互補／共振／同缺／平衡；合盤：§4.2.2 kind 標籤
  emphasis: 'strong' | 'warn' | 'normal' // ★黃金互補＝strong、踩到忌神＝warn
  valueText: string                      // 盲測：「72」；合盤：「小安 8%・阿哲 34%」
  bars: number[]                         // 0–1；盲測 1 條、合盤 2 條（A、B）
}
export function ResonanceChart(props: {
  series: [ResonanceSeries, ResonanceSeries]
  rows: ResonanceBarRow[]                // 恆 5 列，木火土金水順序
  layout: 'side' | 'responsive'          // side＝一律左右並排（盲測卡）；responsive＝手機上下堆疊（合盤）
  ariaLabel: string
}): JSX.Element
```

| | 盲測共鳴卡（`BlindPage`） | 主畫面雙人合盤（`PairDetail`） |
|---|---|---|
| 雷達數值 | `blindResult().energy` 四級（level / 4），**不給精確比例** | `chart.shares` ÷ 兩人五行最大占比，頂點下方可加小字百分比 |
| 圖例 | 「你」＋對方暱稱 | 兩人姓名（A 實線、B 虛線） |
| 長條 | 1 條：`resonance[].value`（兩人合計 0–100） | 2 條：上條 A（實心），下條 B（同色 1.5px 虛線外框、內部留白，呼應雷達的虛線）；旁邊文字寫出兩人百分比，不只靠樣式區分 |
| 狀態文字 | 互補／共振／同缺／平衡（現狀） | §4.2.2 的 kind 標籤 |
| 生日、精確比例 | 一律不顯示（維持現狀） | 照常顯示 |
| 版面 | `layout="side"`：維持現有 150px 雷達＋右側清單，390 寬也並排（外觀不可退步） | `layout="responsive"`：桌機左雷達（約 260px）＋右長條；**手機 390×844 上下堆疊：上雷達（置中、最大 240px）、下長條（滿寬）** |

- 雷達線色沿用盲測卡：A＝`var(--foreground)` 1.5px 實線；B＝`var(--muted-foreground)` 1.25px、`strokeDasharray="3 2"`；底網格 `var(--border)`。
- 長條顏色＝`WX_COLOR[el]`，五行字也用同一色票（與四柱、十神、大運／流年干支同一套，見 §5 UI-2、UI-3）。
- `role="img"` 的 `aria-label` 要寫出兩人＋每個五行的狀態（例：「五行共鳴分佈圖：小安與阿哲。火：阿哲補小安，黃金互補……」），不只靠圖形。

#### 4.2.2 資料：`elementRows()`

在 `relationshipLens.ts` 加純函式（不改分數）：

```ts
export type ElementRowKind = 'golden' | 'complement' | 'favorOnly' | 'ji' | 'bothStrong' | 'bothWeak' | 'aMore' | 'bMore' | 'even'
export interface ElementRow {
  element: WuXing
  a: number; b: number          // 取 chart.shares
  kind: ElementRowKind
  giver?: 'a' | 'b'             // 有方向的才填
  role?: '用神' | '喜神' | '忌神' // 接收方對此五行的角色
}
export function elementRows(r: PairResult): ElementRow[]   // 恆 5 列，木火土金水順序
export function toResonanceRows(rows: ElementRow[], nameA: string, nameB: string): ResonanceBarRow[]   // 轉成共用元件的長條列
```

判定順序（第一條命中）：
1. `golden`：在 `r.complements` 中，且同方向的 `favorMatches.role` 為用神或喜神 → **★ 黃金互補**
2. `complement`：在 `r.complements` 中 → **補短板**
3. `favorOnly`：同方向的 `favorMatches` 為用神／喜神，但接收方沒有偏弱 → **補到喜用**
4. `ji`：`favorMatches.role === '忌神'` → **踩到忌神**
5. `bothStrong`：兩人都 > `STRONG_SHARE` → **都偏旺（同質過載）**
6. `bothWeak`：在 `r.sharedLack` 中 → **都偏弱（共同盲區）**
7. `aMore`／`bMore`：差距 ≥ `LENS_RULES.elementDiff` → **A 較多／B 較多**（只陳述，不說「補」）
8. 其他 `even` → **差不多**

長條狀態文字：有方向的一律寫人名「阿哲→小安 ★黃金互補」，不用左右箭頭；★黃金互補用 `font-semibold text-foreground`，踩到忌神用 `text-destructive`，其他用 `text-muted-foreground`；**純文字，不加底色塊、不做膠囊**。

#### 4.2.3 版面（Panel 移到「命盤合盤」頁籤第一個，標題改成「五行共鳴：你們補在哪」）

**桌機 1280：**
```
┌ 五行共鳴：你們補在哪 ──────────── ── 小安  ┄┄ 阿哲 ┐
│        木                  木 差不多      小安 18%・阿哲 21% │
│     ╱  ──  ╲               ███████                           │
│   水  (實線＋虛線) 火        ┄┄┄┄┄┄┄┄                          │
│     ╲      ╱               火 阿哲→小安 ★黃金互補 8%・34%     │
│    金 ──── 土               ██  /  ┄┄┄┄┄┄┄┄┄┄┄┄               │
│                            …（土、金、水）                    │
│ ─────────────────────────────────────────── │
│ ① ★黃金互補 阿哲的火剛好是小安最缺、也最需要的（用神）……         │
│ ② 同質過載  兩人都旺土：都偏穩、偏固執，該做決定時容易一起拖。     │
│ ③ 共同盲區  兩人都缺金：訂規則、做決斷這塊沒人想出手……            │
│ 百分比是各自命盤裡這個五行的占比，不是兩人比多少。                 │
└────────────────────────────────────────────┘
```

**手機 390×844**：標題＋圖例 → 雷達（置中）→ 5 列長條（狀態文字在五行字同一行，數值換到長條下方；名字只顯示前 4 字）→ 白話解讀 → 百分比說明。

**白話解讀規則**：
- 固定緊接在圖表正下方，依「★黃金互補／補短板 → 同質過載 → 共同盲區」最多 3 段；沒有命中的那段整段不顯示。
- 黃金互補段必須寫出「誰的哪個五行，補了誰的哪個短板，是對方的用神還是喜神」。
- 3 段都沒有時顯示「五行分布相近，沒有明顯互補或共同盲區。」
- 刪掉舊的側標「朱紅箭頭＝…」，換成最下方那行「百分比是…」的說明。

**白話文案範例**（模板 → 範例）：

| kind | 模板 | 範例 |
|---|---|---|
| golden | 「{giver}的{el}剛好是{receiver}最缺、也最需要的（{role}）。{el}代表{flavor}；這方面交給{giver}，{receiver}會輕鬆很多。」 | 「阿哲的火剛好是小安最缺、也最需要的（用神）。火代表熱情、表達與行動力；這方面交給阿哲，小安會輕鬆很多。」 |
| complement | 「{giver}的{el}補到{receiver}的短板（{flavor}）。」 | 「小安的水補到阿哲的短板（思考、彈性與溝通）。」 |
| favorOnly | 「{receiver}的{el}不算少，但{giver}的{el}剛好是{receiver}的{role}，有加分。」 | — |
| ji | 「{giver}很旺的{el}是{receiver}的忌神：{giver}很自然的習慣，{receiver}可能覺得累。」 | 「阿哲很旺的土是小安的忌神：阿哲習慣的『穩、慢、扛下來』，小安可能覺得悶。」 |
| bothStrong | `ELEMENT_OVERLOAD[el]` | 「兩人都旺土：都偏穩、偏固執，該做決定時容易一起拖。」 |
| bothWeak | `ELEMENT_BLINDSPOT[el]` | 「兩人都缺金：訂規則、做決斷這塊沒人想出手，記得指定一人或找外援。」 |

---

## 5. 同波順手修的 3 項 UI

### UI-1 左側人物選單拖曳自由排序

**現況**：`App.tsx:366-421` 依 `visible = filterPeople(people, …)` 渲染；順序＝`people` 陣列順序；`App.tsx:167-170` 的 effect 每次 `people` 變動就呼叫 `savePeople()`，寫到 IndexedDB `kv` store 的 `'people'` 鍵（`people.ts:69`），失敗時寫 localStorage `bazi-synastry:people`。

**做法：陣列順序就是排序，不新增欄位、不升 `DB_VERSION`。**
- `people.ts` 新增純函式 `movePerson(list: Person[], fromId: string, toId: string): Person[]`：把 `fromId` 移到 `toId` 的位置；任一 id 不存在時原樣回傳。
- `App.tsx` 拖曳結束呼叫 `setPeople((l) => movePerson(l, from, to))`，現有 effect 會自動存檔。
- 套件：建議加 `@dnd-kit/core` + `@dnd-kit/sortable`（原生 HTML5 拖放不支援觸控，鍵盤也要自己寫）。**需喬安那確認是否接受新增依賴**，見 §6.3。

**操作**：
- **桌機**：每列最左邊加 `GripVertical` 圖示（lucide，14px，`text-faint`，hover 變 `text-foreground`，`cursor-grab`）。只有按住把手才能拖，點列的其他地方維持勾選。拖曳中原位留一條 2px `--foreground` 插入線，被拖的列 `opacity-60`。
- **鍵盤**：Tab 到把手 → Space 拿起 → ↑／↓ 移動 → Space 放下、Esc 取消；`aria-label="拖曳排序 {name}"`，移動時用 `aria-live` 念出「已移到第 3 位」。
- **手機（`Sheet` 內）**：按住把手 250ms 開始拖（避免和清單捲動衝突），拖到清單上下緣時自動捲動。
- **篩選中**（`query` 或 `tagFilter` 非空）：把手隱藏，清單上方顯示一行小字「清除篩選後可拖曳排序」。

**順序規則**：
| 情境 | 結果 |
|---|---|
| 新增人物（`save()`） | 放最後（現況已是 `[...list, p]`） |
| 分享／報告「存入我的人物清單」（`mergePeople`） | 新的人依序放最後；已存在的人位置不動 |
| 匯入 JSON（`mergeImport`） | **依檔案順序還原**（v1.2 QA 決議，覆蓋舊規則「已存在 id 保留原位」）：檔案內的人依檔案順序排在最前面，已存在 id（含範例人物 `sample-*`）以檔案內容覆蓋並移到檔案中的位置；檔案內重複 id 只取第一筆；檔案中沒有的現有人物不刪除，接在檔案人物之後、彼此維持原相對順序；已有本人時忽略檔案內的本人標記 |
| 刪除／一鍵刪除範例 | 移除該人，其他人相對順序不變 |
| 重整頁面 | 維持上次順序 |
| 合盤 A／B | 依清單順序（排在上面的是 A）；拖曳後合盤左右會跟著換，屬預期行為 |

### UI-2 十神改為純五行彩色文字（拿掉底色塊）

**現況**：`shared.tsx:86-96` `TenGodTag`，字色＝五行色，底色 `color-mix(in oklab, {五行色} 9%, transparent)` 加小圓角。用在：四柱主星十神（`shared.tsx:123`）、藏干十神（`shared.tsx:147`）、大運／流年解說卡（`YunPanel.tsx:36`），v1.1 起另加本命性格區塊（§2）。

**改法**：只改 `TenGodTag` 本身，所有地方一起生效。
- 拿掉 `background`、`rounded-sm`、`px-1`；保留 `data-wx`、字色 `WX_COLOR[wx]`。
- 用粗細和字級區隔層級：

| 位置 | 字級 | 粗細 |
|---|---|---|
| 四柱主星十神 | 14px（`text-sm`） | `font-semibold`（600） |
| 藏干十神 | 12px（`text-xs`） | `font-normal`（400） |
| 大運／流年解說卡、本命性格區塊 | 跟隨內文 | `font-medium`（500） |

- 四柱表的十神、天干、地支、藏干、納音 5 列**全部照常顯示、不收合**（不包 `Fold`）。

**可讀性（冷白極簡背景）**：拿掉底色後，字色要自己撐住對比。最低標準：**所有五行色對白卡 `#FFFFFF`、頁面底 `#F5F6F8`、選取底 `--muted #F1F3F6`，以及深色卡 `#18191D`、深色頁面底 `#0E0F11`、深色選取底 `--muted #1E2025` 都 ≥ 4.5:1**（12px 小字也適用）。這是全站唯一一套五行色票，四柱、十神、大運／流年干支（UI-3）、五行共鳴分佈圖（§4.2）、本命性格區塊（§2）全部共用。

依喬安那的指定，土改琥珀／深黃、金改深灰金（`index.css` 的 `--wx-earth`、`--wx-metal`；`WX_COLOR` 只引用變數，不另寫色碼）：

| 五行 | 淺色現值 → 新值 | 深色現值 → 新值 | 估算對比（白卡／`#F5F6F8`／深色卡） |
|---|---|---|---|
| 土 | `#7A4B2A` 焦糖褐 → **`#8A5A00` 深琥珀** | `#C08457` → **`#E0A43A` 琥珀** | ≈ 5.9／5.5／8.0 |
| 金 | `#9A6F00` 暖黃金 → **`#6B6347` 深灰金** | `#E2B93B` → **`#BDB28F` 灰金** | ≈ 6.0／5.5／8.3 |
| 木、火、水 | 不變 | 不變 | 依 `DESIGN.md`：5.3／5.1／6.5（白卡） |

- 對比為手算估計值，Tibo 實作時以 AC-06 的單元測試實際算出為準；若不到 4.5 就往深調，**不能用淡黃**（例如 `#B8860B` 在白底只有 3.3:1）。
- 金拿掉黃色調、改偏灰，是為了和新的琥珀土一眼分得出來。
- 這個色值會影響**所有**用五行色的地方（四柱字形、長條、雷達、盲測卡、大運／流年干支），不只十神。`DESIGN.md` 的色表與對比那兩段要同步改。**見 §6.3 決策 1。**

### UI-3 大運／流年干支文字統一套用五行配色（v1.1 新增）

**現況**（只讀檢查結果）：四柱用 `Glyph`（`shared.tsx:67`）、大運／流年解說卡標題用 `YunPanel.tsx:17-24` 的 `InkGanZhi`，這兩處已經是五行色；但以下位置的干支仍是**黑色（繼承 `text-foreground`）或灰色（`text-muted-foreground`）**：

| # | 位置 | 現況 |
|---|---|---|
| G1 | `YunPanel.tsx:115-116` 大運卡（9 步）天干、地支兩個大字 | 黑字；選中時 `bg-primary text-primary-foreground` 變成深底白字；已過的大運整張 `opacity-55` |
| G2 | `YunPanel.tsx:161` 流年列（10 年）干支 | 未選、非今年時 `text-muted-foreground` 灰字；其他黑字 |
| G3 | `LiuNianPanel.tsx:202` 流年合盤標題「2026 丙午年」的干支 | 黑字 |
| G4 | `LiuNianPanel.tsx:42` `YearPicker` 快速年份按鈕「2026 丙午」 | 黑字；選中時深底白字 |
| G5 | `LiuNianPanel.tsx:151` 流月節奏條下方的流月地支 | 黑字 |
| G6 | `LiuNianPanel.tsx:177-178` 流月表第一欄流月干支 | 黑字 |

**規定**：
1. **G1–G6 全部改套木火土金水五行配色**：天干依 `GAN_WUXING`、地支依 `ZHI_WUXING`，一字一色，與四柱完全一致。
2. 把 `InkGanZhi` 從 `YunPanel.tsx` 移到 `shared.tsx`，改名 `GanZhi`（`{ gz: string; className?: string }`，每個字輸出 `data-wx`），G1–G6 與解說卡標題**一律用這個元件**，不得在各處自己寫 `style={{ color }}`。
3. 色票＝§5 UI-2 那一套（`WX_COLOR` → `--wx-*` 變數），與十神「純五行彩色文字、去底色背景塊」共用同一份，對比 ≥ 4.5:1。
4. **選取狀態不能再用深色填底**（五行色字放在 `bg-primary` 上對比不夠）：
   - G1 選中：改為 `bg-muted`＋2px `border-foreground` 外框；下方歲數、年份用 `text-foreground font-semibold`。目前大運（未選中）維持 `border-foreground/60` 外框＋「目前」字樣。
   - G4 選中：改為 `bg-muted`＋`border-foreground`＋`aria-pressed`，年份數字 `font-semibold`。
5. **已過的大運不再整張半透明**：`opacity-55` 只套在歲數、年份那兩行小字，干支大字維持 100% 五行色（否則對比跌破 4.5）。
6. G2 的「未選、非今年」不再用灰字區分；改由「選中＝`bg-muted`＋外框」「今年＝上方實心圓點」區分，干支一律五行色。
7. 狀態區分不能只靠顏色：選中靠外框與底色、目前靠「目前」字樣與圓點，這兩項保留。

---

## 6. 範圍切分與驗收標準

### 6.1 In

- `src/lib/personalityProfile.ts`（新）：`monthPattern`、`tenGodWeights`、`natalRelations`、`personalityProfile`
- `src/lib/personalityCopy.ts`（新）：`DAY_MASTER_NATURE`、`STRENGTH_TONE`、`TEN_GOD_PERSONA`、`PATTERN_EXTRA`、`USE_GOD_DIRECTION`、`NATAL_RELATION_TEXT`
- `src/components/PersonalityCard.tsx`（新）＋`src/components/SingleView.tsx`：本命性格區塊放在個人命盤最前面
- `src/lib/relationshipLens.ts`（新）：`pairSignals`、`relationshipLens`、`defaultLens`、`elementRows`、`toResonanceRows`
- `src/lib/lensCopy.ts`（新）：§3.4 句型、`ELEMENT_OVERLOAD`、`ELEMENT_BLINDSPOT`、`ELEMENT_WORK_ROLE`
- `src/lib/rules.ts`：加 `LENS_RULES`、`PERSONALITY_RULES`
- `src/lib/people.ts`：加 `movePerson`
- `src/components/PairView.tsx`：4 個視角頁籤（伴侶／工作同事／生意合夥／家人朋友）、4 個答案卡取代三句摘要、分數縮成一行
- `src/components/charts.tsx`：新增共用 `ResonanceChart`，刪除 `ElementCompare`
- `src/components/PairDetail.tsx`：五行共鳴分佈圖 Panel 改版並移到第一個
- `src/components/BlindPage.tsx`：改用 `charts.tsx` 的 `ResonanceChart`，刪除內部 `Radar`，外觀不變
- `src/components/shared.tsx`：`TenGodTag` 拿掉底色；新增共用 `GanZhi`
- `src/components/YunPanel.tsx`、`src/components/LiuNianPanel.tsx`：G1–G6 干支套五行色、選取狀態改樣式
- `src/index.css`＋`DESIGN.md`：土、金色值
- `src/App.tsx`：視角狀態、人物清單拖曳
- 測試：`tests/personalityProfile.test.ts`（新）、`tests/relationshipLens.test.ts`（新）、`tests/people.test.ts`（補 `movePerson`）、`tests/labels.test.ts` 或新檔（禁用詞、對比）
- `package.json`：`@dnd-kit/core`、`@dnd-kit/sortable`（待確認）

### 6.2 Out（這版不做）

- 計分規則、權重、`analyzeStrength` 判定邏輯、`ENGINE_VERSION` 的任何修改；不新增「關係別分數」
- 判定從格、專旺等特殊格局（只提示需人工判讀）
- 依性別論十神（例：男命看財為妻）——現有引擎不分性別，這版維持
- 本命性格區塊寫進 `buildSinglePrompt`、分享連結、已存報告；用 LLM 產生或潤飾性格文案
- 流年合盤、群組（3 人以上）、盲測頁套用關係視角
- 視角寫進分享連結、已存報告、`buildPairPrompt`
- 記住每組人上次選的視角
- `GroupView` 的群組雷達改用 `ResonanceChart`
- 人物分組／資料夾、多欄排序

### 6.3 待喬安那拍板（3 項）

> 已定案（v1.1）：關係視角 4 種＝伴侶／工作同事／生意合夥／家人朋友；本命性格區塊放在個人命盤最前面；大運／流年干支套五行色；主畫面五行互補改用共用五行共鳴分佈圖。

1. **土／金新色值套用範圍**：(a) 全站五行色一起換（建議，一致；且 UI-3 之後大運／流年也全面上色，更需要一致）；(b) 只有十神用新色、其他維持現值。
2. **新增 `@dnd-kit` 依賴**：同意／不同意。不同意的話，改成每列「上移／下移」按鈕（零依賴、手機可用，但沒有拖曳手感）。
3. **分數縮成一行小字**：同意／維持原本大字。

### 6.4 驗收標準

每條都在**桌機 1280×800** 與**手機 390×844** 各驗一次（標「單元」者只跑測試）。

| 編號 | 驗收內容 | 判定方式 |
|---|---|---|
| AC-01 | 合盤頁標題下方有 4 個視角頁籤，文字依序為「伴侶」「工作同事」「生意合夥」「家人朋友」，手機上一排放得下、不換行、不橫捲；切換後 4 張答案卡立刻換成該視角的問題與答案，干支綜合分數字不變 | 肉眼；單元測試以 spy 確認切換視角時 `analyzePair` 呼叫 0 次 |
| AC-02 | `relationshipLens(r, lens)` 對 4 視角 × 至少 8 組測試命盤（3 組範例人物＋5 組自製：平輩、生、剋、夫妻宮六沖、黃金互補）：恆回 4 個 block；`answer` 非空；每個 block 的 `basis` 至少 1 條（預設句除外），且 `term` 含命理名詞；同一組人換視角，至少 3 個 block 的 `question` 不同；交換 A／B 後答案只有人名互換 | 單元 |
| AC-03 | `defaultLens`：對方標籤含伴侶→伴侶；含同事→工作同事；自訂「合夥人」→生意合夥；含家人或朋友→家人朋友；無標籤→伴侶；本人的標籤不列入；`LENS_LABEL` 4 個值與 AC-01 文字完全一致 | 單元＋肉眼（勾範例・小安＋範例・阿哲，預設為「工作同事」） |
| AC-04 | **主畫面雙人合盤顯示五行共鳴分佈圖**：(1) 是「命盤合盤」頁籤第一個區塊，標題「五行共鳴：你們補在哪」；(2) 有雙人疊圖五角雷達圖，A 實線、B 虛線，圖例寫出兩人姓名；(3) 右側（手機為下方）有木火土金水 5 列互補長條，每列寫出兩人百分比與狀態文字；(4) 手機 390×844 為上雷達、下長條的上下堆疊，不橫捲；(5) 圖表正下方緊接白話解讀，黃金互補段寫出「誰的哪個五行補誰的短板、是用神或喜神」，同質過載、共同盲區各一段，沒命中的段不顯示；(6) 側標不再出現「朱紅箭頭」；(7) `elementRows` 每種 kind 都有測試案例 | 肉眼＋單元 |
| AC-05 | 桌機用滑鼠拖把手、鍵盤（Tab→Space→↑↓→Space）、手機長按把手都能排序；重整後順序不變（IndexedDB 與 localStorage 兩種儲存都驗）；新增的人在最下面；刪除不影響其他人順序；篩選中看不到把手並顯示提示；`movePerson` 有單元測試 | 肉眼＋單元 |
| AC-06 | 十神（四柱主星、藏干、大運／流年卡、本命性格區塊）沒有任何底色塊（computed `background-color` 為透明）；主星 600 粗、藏干 400 粗；五種五行色對 `#FFFFFF`、`#F5F6F8`、`#F1F3F6`、`#18191D`、`#0E0F11`、`#1E2025` 的 WCAG 對比全部 ≥ 4.5:1（測試內用公式算，色值從 `index.css` 讀出）；土、金一眼分得出來，白底上沒有淡黃字 | 單元＋肉眼 |
| AC-07 | **用語檢查**：(1) `src/` 所有使用者看得到的字串與本規格全文，「合」後接「化」的二字詞 0 筆；(2) 資料保護類技術術語 0 筆（禁用詞清單放在測試檔常數 `BANNED_TERMS`，由 Tibo 依 `BRIEF.md` 既有約定補齊）；(3) 命理依據中保留喜用神／忌神／十神／刑沖合害／日主／月令／格局原詞，每條旁邊都有白話；(4) 四柱表的十神、天干、地支、藏干、納音 5 列在兩種尺寸下都直接可見、不需點開；(5) 掃描範圍含 `personalityCopy.ts`、`lensCopy.ts`、`explanations.ts` 與元件字串 | 單元＋肉眼 |
| AC-08 | **不退步**：`npm test` 全綠（含既有 snapshot：範例人物的 `analyzePair` 分數與明細、`analyzeStrength` 結果不變）、`npm run build` 通過；`personalityProfile.ts`、`personalityCopy.ts`、`relationshipLens.ts`、`lensCopy.ts` 沒有任何 `fetch`／網路／LLM 呼叫，也不 import `prompt.ts`；盲測共鳴卡改用共用元件後，390×844 截圖與方案三外觀一致（雷達＋右側長條並排、不顯示精確比例與生日）；全專案只剩 `ResonanceChart` 一套雙人雷達（`grep` 不到 `ElementCompare` 與 `BlindPage` 內部 `Radar`） | 單元＋CI＋肉眼 |
| AC-09 | **本命性格與天生格局**：(1) 【v1.2.1 改】個人命盤（含暫時檢視）內容區第一屏是「四柱｜五行分布」，「本命性格與天生格局」緊接其後，位置在喜用神、大運之前；(2) 有命理名詞列（含「日主{干}{五行}・{身強弱}」與「月令{十神}格」或「{十神}當令」）＋一句白話總結；(3) 固定 3 個子區塊，標題依序為「核心性格與行事風格」「天生優勢與適合發展方向」「需要避免的雷點與注意事項」，各 1–3 句、各有收合的「命理依據」；(4) 桌機 3 欄、手機 1 欄，手機第一屏看得到 (a) 標題；(5) 單元測試：`monthPattern` 涵蓋本氣透干、中氣透干、未透（當令）、建祿格、月刃格、時辰不明不看時干；`tenGodWeights` 權重與 `tenGodGroupCounts` 一致；主導／過旺門檻邊界；`natalRelations` 只回沖刑害且不含合；極旺極弱只出提示不判格；同一命盤輸出完全相同；§2.3 示意命盤（癸酉・甲子・丙戌・己亥）的格局判定為「正官格」、雷點含酉戌害 | 單元＋肉眼 |
| AC-10 | **大運／流年干支五行配色**：§5 UI-3 表中 G1–G6 每個干支字都有 `data-wx`，computed `color` 等於對應 `--wx-*`；全部經由 `shared.tsx` 的 `GanZhi` 輸出（`YunPanel`、`LiuNianPanel` 內 `grep` 不到自寫的干支 `style={{ color` ）；選中的大運卡與年份按鈕不再是深色填底；已過的大運干支大字不透明；淺色與深色主題、選中與未選中狀態下對比都符合 AC-06 | 單元＋肉眼 |
| AC-11 | **§7 強制對抗式審查閘門**：§7 所有測項（HP-1～HP-3、RV-1～RV-4、DS-1～DS-7）在桌機與手機各跑一次全數通過；標【已接受風險】者只驗「行為與 §7 描述一致、不白屏、不丟資料」 | 單元＋肉眼（Eva 對抗測試） |

---

## 7. 強制對抗式審查閘門（Hard Gate｜正向／逆向／破壞式三流程）

> **⛔ 閘門規則**：本章任一測項未過，本版不得合併。每條風險只能是【緩解措施】（Tibo 要寫的防呆，附測項）或【已接受風險】（不修，但 Eva 要驗證「壞得可控」：不白屏、不丟人物資料、不出 `NaN`／`undefined` 字樣）。
>
> 涵蓋 5 大改動：**C1** 本命性格（§2）｜**C2** 4 種關係視角（§3）｜**C3** 五行共鳴雷達圖＋互補長條（§4.2）｜**C4** 人物選單拖曳排序持久化（UI-1）｜**C5** 十神與大運流年純五行彩色文字（UI-2、UI-3）。

### 7.1 正向流程（Happy Path）

**完整路徑與預期結果**：

| 步驟 | 操作 | 預期結果 |
|---|---|---|
| 1 | 點左側某人，開個人命盤 | 第一個 Panel 是「本命性格與天生格局」：命名列＋總結＋3 子區塊；四柱十神為純五行色字、無底色塊（C1、C5） |
| 2 | 往下看大運／流年 | G1–G6 干支一字一色；選中＝`bg-muted`＋外框，不是深底白字（C5） |
| 3 | 勾選兩人進合盤 | 標題下 4 個視角頁籤，預設依 `defaultLens`；「命盤合盤」第一個區塊是五行共鳴分佈圖＋白話解讀（C2、C3） |
| 4 | 依序點 4 個視角 | 4 張答案卡即時換題換答，干支綜合分不變，`analyzePair` 不重跑（C2） |
| 5 | 拖曳左側人物把手調整順序 | 插入線＋原列 `opacity-60`；放開後順序更新，合盤 A／B 依新順序（C4） |
| 6 | 重整頁面 | 人物順序、勾選人維持；視角回到 `defaultLens`（設計如此，不記憶）（C2、C4） |

**風險**：

| 編號 | 改動 | 風險 | 處理 |
|---|---|---|---|
| HP-1 | C1 | 時辰不明時只用三柱推格局，月令格局與十神佔比可能偏移，甚至「天生優勢」寫的方向和喜用神建議互相打架（例：性格卡說「適合開創」，喜用神卻要求守成） | 【緩解措施】(1) 時辰不明一律顯示 §2.4 的 `notes`；(2) 「適合發展方向」那句**只能從 `USE_GOD_DIRECTION[喜用神]` 取**，不從十神佔比另寫方向，確保與喜用神卡同源；(3) 測項：同一命盤「本命性格」與「喜用神」卡的方向五行一致；時辰不明的範例必出 notes |
| HP-2 | C3 | 兩人五行高度相似：雷達兩條線幾乎重疊；5 列全是「差不多」、沒有 ★黃金互補，白話解讀區變空或重複同一句 | 【緩解措施】(1) B 線維持虛線＋圖例，重疊時仍可辨；(2) 3 段都沒命中 → 只顯示一句「五行分布相近，沒有明顯互補或共同盲區。」（§4.2.3），不得出現空標題或重複段落；(3) 測項（v1.2 QA 決議：程式不改，保留「共同盲區」真實提醒）：用**五行均衡**的測試命盤 **1976-02-18 14:30、出生地預設台北**（丙辰 庚寅 庚子 癸未，五行約 木 20%／火 20%／土 22%／金 18%／水 20%，男女皆同）存成兩筆合盤，解讀區恰好 1 句「五行分布相近，沒有明顯互補或共同盲區。」、5 列狀態皆「差不多」（`tests/relationshipLens.test.ts` 已用程式驗證）。**同生日但五行偏缺**（例：範例・阿哲 1990-11-03 23:20 自己×自己）會顯示「都偏弱（共同盲區）」段落，屬預期行為，不算 HP-2 失敗 |
| HP-3 | C4 | 拖曳後合盤 A／B 左右對調，使用者以為「結果變了」 | 【已接受風險】§5 UI-1 已定義「排在上面的是 A」；分數與答案只有人名互換（AC-02 已驗），不另做提示 |

### 7.2 逆向流程（Reverse Path）

**與設計相反的操作**：拖到一半按 Esc／拖到清單外放開／拖完立刻刪掉那個人；只剩 0 或 1 人時想合盤；在 4 視角間狂點；把同一人的兩筆重複資料拿來合盤（「自己跟自己」）；在 iOS 無痕、LINE 內建瀏覽器裡清掉網站資料後重開。

| 編號 | 改動 | 風險 | 處理 |
|---|---|---|---|
| RV-1 | C4 | 拖曳取消（Esc、拖到清單外、手機長按未滿 250ms 就滑動）仍觸發 `movePerson`，或把手機捲動誤判成拖曳 | 【緩解措施】(1) 只在拖曳結束且有落點、落點 id ≠ 被拖 id 時呼叫 `movePerson`，其餘一律不動；(2) 手機長按 250ms 門檻＋位移容忍 5px；(3) 測項：Esc 取消、拖出清單外放開、快速上下捲動清單 → 順序與儲存內容完全不變 |
| RV-2 | C4 | 拖完立刻刪除該人，或刪到剩 0／1 人：勾選的 id 指到不存在的人，合盤區殘留舊結果或報錯 | 【緩解措施】(1) 刪除時同步把該 id 從 `selected` 移除；(2) 合盤人數不足 2 時顯示「再勾選 1 人即可合盤」，0 人時顯示新增引導；(3) 測項：選 2 人→刪 1 人→畫面回到單人或提示，不白屏、無殘留卡片 |
| RV-3 | C2 | 4 視角狂點（1 秒 10 下以上）造成閃爍、答案卡與頁籤不同步；「自己跟自己」：清單 id 唯一無法重複勾選，但同一生日存成兩筆可以合盤 | 【緩解措施】視角結果只用 `useMemo(pair, lens)` 同步算，無非同步、無動畫等待；測項：狂點 20 下後，選中頁籤的 `aria-selected` 與卡片問題一致。【已接受風險】同生日兩筆合盤：五行全「差不多」、結果合理但無意義，不擋（走 HP-2 空狀態文案） |
| RV-4 | C4 | iOS 無痕／LINE 內建瀏覽器清掉網站資料（IndexedDB＋localStorage）後重開：自訂排序與人物全部消失，回到範例人物 | 【已接受風險】這版無後端，資料只存本機；既有「匯出 JSON」即備份手段。Eva 驗證：清資料後重開不白屏、範例人物正常出現、匯入舊 JSON 後順序依檔案順序還原（v1.2 QA 決議：`mergeImport` 以檔案順序為準，範例人物 id 已存在時亦同；檔案中沒有的現有人物接在後面，規則見 §5 UI-1；`tests/peopleOrder.test.ts` 已覆蓋） |

### 7.3 破壞式流程（Destructive / Adversarial Path）

**極端與非預期輸入**：100 字姓名、含 HTML 標籤的姓名；手動改壞 IndexedDB／localStorage 的人物陣列；出生年 1900／2100、立春交界前後 1 分鐘；某五行 0%；手機橫向、系統字體 200%。

| 編號 | 改動 | 風險 | 處理 |
|---|---|---|---|
| DS-1 | C3、C4 | 匯入或輸入 100 字姓名，或含 `<script>`、`<img onerror=…>` 的姓名：撐爆雷達圖例／長條數值文字／拖曳列，或被當成 HTML 執行 | 【緩解措施】(1) 姓名一律走 React 文字節點，禁用 `dangerouslySetInnerHTML`，SVG `<text>` 只放字串；(2) 新增／匯入時姓名 `trim` 後截到 20 字；(3) 圖例、長條、拖曳列一律 `truncate`＋`title` 顯示全名，手機長條名字只顯示前 4 字（§4.2.3）；(4) 測項：匯入 100 字姓名與 `<img src=x onerror=alert(1)>` 姓名，畫面不跳窗、不橫捲、SVG 不超出 viewBox |
| DS-2 | C4 | 手動改儲存的人物陣列：重複 id、缺 `id`、非陣列、損毀 JSON → 拖曳時 `movePerson` 找錯人、React key 重複，或載入直接拋錯白屏 | 【緩解措施】(1) `loadPeople` 讀到非陣列或 `JSON.parse` 失敗 → 當作沒資料，且**不自動覆寫**原字串（避免壞資料被範例蓋掉後無法救回）；(2) 逐筆 `normalizePerson`，缺 id 補 `newId()`，重複 id 只保留第一筆；(3) `movePerson` 任一 id 不存在原樣回傳（§5 UI-1 已定）；(4) 測項：分別塞入 `"[{"`、`{}`、`[{"id":"a"},{"id":"a"}]`、缺 id 的陣列，重整後不白屏、清單無重複、可拖曳 |
| DS-3 | C3 | 某五行 0%、`shares` 缺欄位或兩人全為 0：正規化「÷ 最大占比」除以 0，雷達 `points` 出現 `NaN` 整張圖消失、長條寬度 `NaN%` | 【緩解措施】(1) 正規化分母取 `Math.max(maxShare, 0.0001)`；(2) 每個值過 `Number.isFinite`，否則當 0，並夾在 0–1；(3) 0% 畫在雷達中心、長條寬 0 但文字照寫「0%」；(4) 測項：`shares` 全 0、單一五行 100%、缺一個鍵，SVG 字串不含 `NaN`，畫面不含「NaN」「undefined」 |
| DS-4 | C1、C5 | 出生年 1900、2100 邊界或立春交界前後 1 分鐘：年柱、月柱跳換，本命性格格局與大運整組變；超出曆法範圍可能拋錯 | 【緩解措施】(1) 表單與匯入限制 1900–2100，超出顯示「僅支援 1900–2100 年出生」並拒收；(2) 測項：1900-01-01、2100-12-31、立春當刻前後 1 分鐘各一筆，四柱與 `lunar-javascript` 一致、本命性格可產出、不拋錯。【已接受風險】立春交界分鐘級誤差受真太陽時與出生地影響，沿用現有引擎結果，不另提示 |
| DS-5 | C2、C3、C5 | 手機 390×844 轉橫向，或系統字體放大 200%：4 個視角頁籤換行、四柱 5 列擠爆、雷達與長條互相蓋住 | 【緩解措施】(1) 視角頁籤 `whitespace-nowrap`，字體 200% 時允許頁籤列橫向捲動（僅此情境例外，預設尺寸仍不得橫捲）；(2) 四柱表欄寬用 `minmax(0,1fr)`，干支字不縮小但可換行；(3) 雷達用 `viewBox` 等比縮放、最大 240px，手機長條永遠在雷達下方；(4) 測項：390×844 直、橫兩向＋縮放 200%，無元素重疊、四柱 5 列都看得到 |
| DS-6 | C5 | 系統「強制深色」或高對比模式（部分 Android、LINE 內建瀏覽器）把五行色改掉，土／金分不出、或字色貼近底色 | 【已接受風險】無法控制瀏覽器強制改色；五行字本身就是文字（木火土金水、干支字），不只靠顏色辨識。Eva 驗證：強制深色下字仍可讀、無同色字貼底 |
| DS-7 | C4 | 同一瀏覽器開兩個分頁同時編輯人物清單（新增、刪除、拖曳、匯入）：兩邊各自持有記憶體中的清單，最後存檔的分頁整份覆寫另一邊的修改 | 【已接受風險】（v1.2 QA 決議）純本機個人工具，採 last-write-wins，不做跨分頁同步或鎖定。Eva 驗證：兩分頁交錯操作後重整，清單＝最後存檔那一分頁的內容，不白屏、資料格式不損毀 |

### 7.4 閘門判定

- 【緩解措施】9 條（HP-1、HP-2、RV-1、RV-2、RV-3 前半、DS-1～DS-5）：測項通過＝綠。
- 【已接受風險】6 條（HP-3、RV-3 後半、RV-4、DS-4 後半、DS-6、DS-7）：Eva 驗「壞得可控」即綠，不要求修。
- 全綠才可合併；任一紅即退回 Tibo，修完重跑整章。

---

## 8. 交接備忘

| 項目 | 內容 |
|---|---|
| 規格版本 | v1.2（2026-12-12） |
| 審查閘門 | **✅ 已通過 §7 強制對抗式審查閘門（正向／逆向／破壞式）**：規格層面風險已全數標註處理方式；實作是否過關以 AC-11 為準 |
| 給 Tibo | 動工前先讀 §7，【緩解措施】欄就是防呆清單；優先序：DS-2（儲存資料損毀）＞ DS-3（雷達 `NaN`）＞ DS-1（長姓名／HTML 字串）＞ RV-1、RV-2（拖曳取消與刪除）＞ 其餘 |
| 給 Eva（QA） | §7 每條「測項」直接當對抗測試案例跑，編號沿用 HP／RV／DS；結果回填 AC-11 |
| 仍待拍板 | §6.3 三項（土金色值範圍、`@dnd-kit` 依賴、分數縮小）。若不接受 `@dnd-kit`，RV-1 改測「上移／下移」按鈕在第一列／最後一列時停用 |

---

## v1.4 補充（2026-12-12，兩人合盤方向 A＋喜用神仇神）

**結論卡＋下方 3 頁（v1.4 方向 A，覆蓋 v1.1 的 4 答案卡）**：
- 頂部 4 格 segmented 切換關係視角（伴侶／工作同事／生意合夥／家人朋友）。
- 結論卡：左邊「{視角}視角契合度」（`lensScore()`，0–100）＋中性灰類型標籤＋一句白話結論；右邊 `bg-aside`「五行互補速查（誰補誰）」。
- 四視角各自加權：只把既有干支明細依視角重點加權（伴侶重日柱與互補、工作同事重月柱與十神互看、生意合夥重財官與互補、家人朋友重年柱與合）。**此項覆蓋 §0.3「不新增任何分數」原則。**
- 原「干支綜合分・N 合 M 沖」移到結論卡底部折疊列，預設收合、標「不隨視角變動」，展開看天合地合／刑沖明細。
- 下方 line Tabs：**相處重點**（預設；md 以上左 2/3「你們合拍的地方」、右 1/3 `bg-aside`「最容易踩到的點＋可以這樣做」，手機堆疊）｜**互動摩擦與避雷**｜**五行與十神對照**。
- 切換視角時分數、結論、速查、下方內容一起換；全部由 `lensView(pair, lens)` 純函式產生並快取，不重跑 `analyzePair`。
- 主結論與白話建議不出現干支合沖組合字、「夫妻宮」「正財」「正官」等術語（只留在折疊明細與「五行與十神對照」）；prose 人名經 `proseName()` 去掉「範例・」。

**單人喜用神補仇神**：總結點名忌神與仇神；速查分「補能量（用神／喜神）」與「少碰（忌神／仇神）」；「少碰・減消耗」上段忌神・主避、細線下仇神・次避，同五行只列 1 條。
