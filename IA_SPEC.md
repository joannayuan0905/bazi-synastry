# bazi-synastry 單人命盤頁 Tier 1–4 改版＋三區獨立 AI 解盤：實作級規格書（IA_SPEC）

> 撰寫：阿啾 (PM)｜實作：Tibo (RD)｜驗收：叛逆 Eva (QA)｜設計依據：啾啾妹 `DESIGN_AI_BLOCKS.md`｜策略依據：`IA_STRATEGY.md`
> 本文件只定「做什麼、做到哪、怎麼驗」。版面與視覺細節一律以 `DESIGN_AI_BLOCKS.md` 為準，本文件不重畫，只補實作介面與邊界。

---

## §0 文件資訊與拍板摘要

### 0.1 文件資訊

| 項目 | 內容 |
|---|---|
| 版本 | v1 |
| 日期 | 2026-12-14 |
| 狀態 | **已確認｜可交 Tibo (RD) 動工** |
| 審查 | **已通過 §6 強制對抗式審查閘門**（審查方式：PM 以對抗式視角逐條推演正向／逆向／破壞式流程，每條附緩解或已接受風險；Eva 依 §6 測項逐條覆核簽核，任一條未簽核即視為 PR 不可合併） |
| 讀過的原始檔 | `IA_STRATEGY.md`、`DESIGN_AI_BLOCKS.md`、`DESIGN.md`、`src/lib/aiReading.ts`、`llmCache.ts`、`llmConfig.ts`、`llmPayload.ts`、`llmClient.ts`、`prompt.ts`、`liunian.ts`、`fortune.ts`、`yunSelection.ts`、`rules.ts`（片段）、`explanations.ts`（片段）、`src/components/SingleView.tsx`、`StrengthCard.tsx`、`YunPanel.tsx`、`AiReadingCard.tsx`、`src/index.css`、`tests/wuxingColors.test.ts`、`tests/llmPayload.test.ts` |
| 合併規則 | **PR 合併前必須等喬安那明確回覆同意**（見 §8） |

### 0.2 喬安那已拍板定案（逐項照抄，不可更改）

| # | 拍板內容 | 本規格落點 |
|---|---|---|
| 1 | 單人頁 Tier 1 → Tier 4 與三區獨立 AI 解盤，**完全照 `DESIGN_AI_BLOCKS.md` 定案**：喜用神獨立橫條、大運與流年分兩張獨立卡、三顆灰階 AI 按鈕尺寸階梯＋範圍標籤、手機底部快速跳轉列、零底色純字色、Lucide 細線圖示 | §2、§3 |
| 2 | 全站「金」文字色定案 **B `#D49B00`**（深色 `#F5C518`），零底色、零膠囊、零額外描邊；同步更新 `src/index.css`、`DESIGN.md`、`tests/wuxingColors.test.ts`（色相約 43.9°／亮度約 0.416、白底對比門檻調整、鎖定色碼斷言） | §4.1 |
| 3 | Anthropic 清單新增 `claude-fable-5-2`：**放清單末位、預設維持 Sonnet、只提示建議不自動切換**；未查證的定價／effort 參數如實標註待查證 | §4.2 |
| 4 | 三區（本命含大運總論／大運盤／流年盤）都沿用現有 `aiReading.ts` 背景不中斷機制與 `llmCache.ts` 跨模型快取；無 Key 時三區各自一鍵複製專業 Prompt | §3 |
| 5 | 禁用「合化」全專案清理：`StrengthCard.tsx:162`、`fortune.ts:21`、`prompt.ts:128`、`llmPayload.ts:95`、對應測試 `tests/llmPayload.test.ts:105`，以及 grep 到的所有違規處；替換文案本身嚴禁含被禁字詞 | §5 |
| 6 | 長期鐵律：命理專有名詞保留並附白話；四柱十神／藏干／納音全開不收合，只收合推導過程；單人流月新增 `analyzeSingleYear`／`singleMonthAdvice`／`SINGLE_MONTH_TONE`，**不改底層排盤演算法**，做好 >2099 年防護；`llmClient.ts` 截斷輸出標記 `ai-truncated` 防污染快取；全程繁體中文、台灣用語 | 全文；§3.4、§3.8、§6 |

`DESIGN_AI_BLOCKS.md` §8 的三個版面決策，依拍板 1 一律採推薦案：決策①＝(c) 喜用神獨立橫條（桌機在四柱｜五行正下方整行寬、手機排在五行之前）；決策②＝(a) 兩張獨立卡；決策③＝(a)+(b) 按鈕階梯＋範圍標籤，**手機底部跳轉列要做**。AI-12（Sparkles）維持保留。

### 0.3 PM 補齊的實作細節（不在拍板六項內，由 PM 定案，Tibo 照做）

| # | 細節 | 決定 | 理由 |
|---|---|---|---|
| P-1 | `max_tokens` 採 IA 4.4 **方案甲** | 實際上限＝`min(128000, max(使用者設定, 該區下限))`；下限：本命 16,384、大運 16,384、流年 32,768；**自訂端點（`custom`）不拉高**，完全照使用者設定 | 流年 9 章＋12 列最容易被截斷；本機模型常有較小上限，拉高會直接 400 |
| P-2 | 快取多一個「篇別」維度 `slot` | `natal`／`dayun:<干支>@<起始年>`／`liunian:<年份>@<大運干支><起始年>`，進 cacheKey、退回查詢、清除範圍 | 現行 `getLatest(scope, lens)` 不分篇，三區會互相顯示對方舊內容（IA 4.5） |
| P-3 | 本命指紋排除 `currentYear`、`currentDaYun` | 新增 `natalFingerprint`；雙人 `chartFingerprint` **不動** | 每逢新年本命快取不失效（IA 4.1）；雙人快取不受波及 |
| P-4 | 規則速覽 5 欄 | 新增「財運資源」文案（`MONEY`、`MONEY_TONE`）；「家庭人際」沿用現有 `PEOPLE_DY`／`PEOPLE_LN`；**`DOMAIN_KEYS`（4 欄）不動**，另立 `SINGLE_DOMAIN_KEYS`（5 欄） | 保護既有 `fortune.test.ts` 與「四項提醒齊全」斷言 |
| P-5 | `PROMPT_VERSION` | `llm-v1` → `llm-v2` | `METHOD` 合的寫法改了，雙人 Prompt 也變，舊快取應自動失效（退回機制仍會顯示舊篇） |
| P-6 | 選取狀態上提的位置 | 新增 `YunTiers`（Tier 3＋4 的共同父層）持有 `useReducer`，沿用 `YunPanel` 現有的 `key` 規則重置 | Tier 2 與 1a 膠囊只需要「目前」，不需要「選中」；上提到兩卡共同父層即可，避免整頁重繪 |
| P-7 | 單人流月調性門檻初值 | `SINGLE_MONTH_TONE = { harmony: 1, tension: -1.5 }` | 雙人 `TRANSIT_TONE`（2／-3）是兩人加總；單人約取一半。Tibo 用 200 張隨機盤跑分布，目標順／平／壓約 3：6：3，若偏離超過 ±1 個月需回報 PM 再調，不得自行改 |
| P-8 | 截斷的半截文字 | 留在畫面、可複製／下載（.md 開頭標註「內容不完整」），**一律不寫快取** | 使用者已付費，丟掉不合理；但絕不能被當完整結果重用 |

### 0.4 待查證項（上線前必須補齊，未查證前文案不得寫具體數字）

| # | 項目 | 目前處置 | 負責 |
|---|---|---|---|
| V-1 | `claude-fable-5-2` 是否接受現行 `output_config.effort`（low／medium／high）與等級 | **待查證**。現行 `isAnthropic5` 規則會比對成功並自動帶 effort；若官方不接受，改為把該 ID 排除在 effort 之外（見 §4.2） | Tibo 查官方文件＋實測一次 |
| V-2 | `claude-fable-5-2` 單價 | **待查證**。說明文字只寫「最高階・費用與等待時間較高」，**不寫任何價格數字** | PM 查官方定價頁 |
| V-3 | `claude-fable-5-2`、`claude-haiku-5-5` 的最大輸出 token | **待查證**。若小於 32,768，流年下限需改為「取 min(下限, 模型上限)」 | Tibo |
| V-4 | OpenRouter 上 Fable 的實際 slug、`anthropic/claude-sonnet-4` 是否仍可用 | **待查證，本輪不改 OpenRouter 清單** | PM |
| V-5 | 三區實際 token 用量 | 用 3 張真實命盤（含時辰不明 1 張）各跑一次，記錄輸出 token，校正 P-1 下限 | Tibo |
| V-6 | `SINGLE_MONTH_TONE` 分布 | 依 P-7 跑分布回報 | Tibo |
| V-7 | 新金色 `#F5C518` 深色對比 | PM 手算約 10.8／11.8／10.0，以測試實算為準並回填 `DESIGN.md` | Tibo |

---

## §1 變更檔案總覽與架構邊界（In / Out）

### 1.1 變更檔案總覽

| 檔案 | 動作 | 重點 |
|---|---|---|
| `src/components/SingleView.tsx` | 改 | 重排為 Tier 1a／1c／1d／1e／2／3／4；掛 `JumpBar`；拿掉單人 `keyTags` 與 `AiReadingCard` |
| `src/components/StrengthCard.tsx` | 改 | 拆出 `FavorBar`（Tier 1e 橫條）；`SceneTabs` 改為可被 Tier 2 收合區重用的獨立 export；第 162 行禁詞清理 |
| `src/components/YunPanel.tsx` | 改（拆分） | 拆成 `YunTiers`（狀態父層）＋`DaYunCard`（Tier 3）＋`LiuNianCard`（Tier 4）；`FortuneCard` 改為規則速覽 5 欄 |
| `src/components/AiReadingSlot.tsx` | **新增** | 三區共用 AI 卡（`DESIGN_AI_BLOCKS.md` §3） |
| `src/components/LiuYueStrip.tsx` | **新增** | Tier 4 的 12 流月條（桌機 12 欄、手機 6×2） |
| `src/components/JumpBar.tsx` | **新增** | 手機底部跳轉列 |
| `src/components/AiReadingCard.tsx` | 小改 | `CopyProPromptButton` 加選填 `label`／`toastLabel`；`Status` 加 `truncated` 分支；`ResultTools` 接受 `truncated`。雙人頁行為不變 |
| `src/lib/prompt.ts` | 改 | `ReadingKind`、`PromptRequest.kind／minOutputTokens／slot`、`natalRequest`／`dayunRequest`／`liunianRequest`、三份骨架、`METHOD` 合的寫法、`PROMPT_VERSION='llm-v2'` |
| `src/lib/llmPayload.ts` | 改 | `natalChartData`、`natalBrief`、`buildNatalPayload`／`buildDaYunPayload`／`buildLiuNianPayload`；第 95 行禁詞清理 |
| `src/lib/liunian.ts` | 加 | `inYearRange`、`analyzeSingleYear`、`SingleMonth`／`SingleYear` 型別、`SINGLE_TONE_LABEL`（**不改既有函式**） |
| `src/lib/explanations.ts` | 加 | `singleMonthAdvice`（不改 `monthAdvice`） |
| `src/lib/rules.ts` | 加 | `SINGLE_MONTH_TONE`、`MIN_OUTPUT_TOKENS` |
| `src/lib/fortune.ts` | 加＋改 | `MONEY`、`MONEY_TONE`、`SINGLE_DOMAIN_KEYS`、`SINGLE_DOMAIN_LABEL`、`FortuneReading.money`；第 21 行禁詞清理 |
| `src/lib/llmCache.ts` | 改 | `CachedReading.slot`、`readingKey` 加 slot、`getLatest(scope, lens, slot)`、`clearSlot`、`natalFingerprint`、`put` 拒收截斷 |
| `src/lib/aiReading.ts` | 改 | `ReadingTarget.slot`、`ReadingPhase` 加 `truncated`、job 帶 slot、`clearSlot` |
| `src/lib/llmClient.ts` | 改 | `StreamResult.truncated`；`outputLimit` 套下限（自訂端點除外） |
| `src/lib/llmConfig.ts` | 改 | Anthropic 清單末位加 `claude-fable-5-2`；`modelInfo` 顯示名稱與標籤 |
| `src/components/AiSettings.tsx` | 小改 | 模型選單顯示 `modelInfo.label`＋`tag`；輸出上限欄下方加一行下限說明 |
| `src/index.css` | 改 | `--wx-metal`：淺 `#D49B00`、深 `#F5C518` |
| `DESIGN.md` | 改 | 金色表列、對比表、v1.2.1 註記段落 |
| `tests/wuxingColors.test.ts` | 改 | 金字門檻調整＋鎖定色碼 |
| `tests/llmPayload.test.ts` | 改 | 第 105–107 行斷言 |
| 新增測試 | 新增 | `tests/singleYear.test.ts`、`tests/threeReadings.test.ts`、`tests/aiSlot.test.tsx`、`tests/truncation.test.ts`、`tests/bannedTerms.test.ts`（見 §7） |
| 既有測試 | 調整 | 單人頁會出現 3 個 `ai-reading`／`copy-pro-prompt`：`tests/aiUi.test.tsx` 等凡在單人頁用單數查詢者，改以 `data-kind` 篩選（`[data-testid="ai-reading"][data-kind="natal"]`）；**不得刪測項** |

### 1.2 架構邊界

**In（本次要做）**
- 單人頁版面 Tier 1–4、三區 AI、手機跳轉列、12 流月條、規則速覽 5 欄。
- 單人流月規則函式（純函式，只組合既有 `liuYueList`＋`personTransit`）。
- 三份 Prompt／Payload、快取 slot、截斷處理、`max_tokens` 下限。
- 金字色、Fable 清單、禁詞清理。

**Out（本次不做，碰到就是越界）**
- **底層排盤演算法**：`bazi.ts`、`strength.ts`、`relations.ts`、`liuYueList`、`personTransit`、`liuNianGanZhi`、`explainFortune` 的計分邏輯、`TRANSIT_WEIGHTS`、`TRANSIT_TONE`、`YEAR_RANGE` 一律不改。
- 雙人頁（`PairView`、`PairDetail`、`LiuNianPanel`、雙人 `AiReadingCard`）行為與版面；只承受 `METHOD` 文字變更與 `PROMPT_VERSION` 升版。
- 群組 Prompt（`buildGroupPrompt`）。
- OpenRouter 清單（V-4 查證前不動）。
- `--wx-metal-fill`（長條、圓點仍為 `#E8B10A`／`#F5C518`）。
- 新增任何後端、帳號、雲端儲存；API Key 規則（只存 localStorage、只進 Header）不變。
- 自動切換模型（只提示）。

---

## §2 單人頁 Tier 1 → Tier 4 元件拆分與狀態流

### 2.1 元件樹

```
SingleView（person, self, tags）
├─ Tier1Identity          1a 身分列＋兩顆時間膠囊（目前大運／今年）
├─ Warnings
├─ @container grid
│   ├─ PillarsPanel        1c 四柱（全開）＋ZiDualPillars       order: 1
│   ├─ FavorBar            1e 喜用神橫條                        mobile order: 2；@4xl: 第 2 列、跨兩欄
│   └─ ElementsPanel       1d 五行＋「權重說明」收合            mobile order: 3；@4xl: 第 1 列右欄
├─ section#tier-natal      Tier 2
│   └─ AiReadingSlot kind="natal"
│       └─ 收合區：「規則版生活場景建議」（SceneTabs）、「規則版性格速寫」（PersonalityCard）
├─ YunTiers key={現行 YunPanel key 規則}
│   ├─ section#tier-dayun   Tier 3：DaYunCard
│   │   ├─ 九步時間軸（dayun-card-*）
│   │   ├─ 選中大運摘要＋規則速覽 5 欄＋命理依據收合
│   │   └─ AiReadingSlot kind="dayun"
│   └─ section#tier-liunian Tier 4：LiuNianCard
│       ├─ 該大運十年流年列（liunian-item-*）
│       ├─ 年度抬頭＋LiuYueStrip（12 流月）＋流月明細表收合
│       ├─ 規則速覽 5 欄＋命理依據收合
│       └─ AiReadingSlot kind="liunian"
└─ JumpBar（僅手機、僅單人頁）
```

### 2.2 各 Tier 實作要點（視覺數值一律照 `DESIGN_AI_BLOCKS.md` §2、§6）

| Tier | 元件 | 實作要點 | 預設狀態 |
|---|---|---|---|
| 1a | `Tier1Identity` | 沿用現行標題、`SelfBadge`、`set-self`、`ChartMeta`。右側兩顆 `outline` 膠囊：「目前：○○大運」「今年：2026 丙午」，點擊以 `scrollIntoView({ block: 'start' })` 捲到 `#tier-dayun`／`#tier-liunian`，**不改變選取**（要回到目前請按 `back-to-current`）。起運前沒有目前大運時，第一顆改「尚未起運」且 disabled | 展開 |
| 1c | `PillarsPanel` | `PillarTable`＋`ZiDualPillars` 原樣；卡標題旁加一句白話身分（沿用 `DAY_MASTER_PERSONA` 前半句，例：「你是庚金：像刀斧，果斷直接」）。**十神／藏干／納音全開，不得包進任何 `Fold`／`details`** | 全開 |
| 1d | `ElementsPanel` | `ElementBars` 原樣；「權重說明」維持收合（屬推導過程） | 長條展開、權重說明收合 |
| 1e | `FavorBar`（從 `StrengthCard` 拆出） | 由左至右：`strength-verdict`（`STATUS_TAG_CLASS`）→ `favor-summary` 結論句（16.5px／600，五行字上色）→ 用／喜／忌／仇四格（`WxMark`＋字＋一句白話，保留 `strength-roles`、`roles-*`）→ 特殊格局提示（`special-pattern-hints`，2px 前景色左線，末尾連結「請 AI 覆核 ↓」捲到 `#tier-natal`）→ `Fold testId="strength-details"`「判斷依據與說明」 | 結論與四格展開；依據收合 |
| 2 | `AiReadingSlot kind="natal"` | 2px `--primary` 頂線＋1px 細框，無底色；底部兩個收合：`Fold testId="scene-fold"`「規則版生活場景建議」（內含原 `SceneTabs`，保留 `favor-scenes`、`scene-*`）、`Fold testId="personality-fold"`「規則版性格速寫」 | 見 §2.4 |
| 3 | `DaYunCard` | 九步時間軸（現有樣式與 `dayun-card-*`、`dayun-meta`）→ 選中大運摘要（`dayun-detail`：干支＋十神白話＋調性標籤＋`fortune-headline`）→ 規則速覽 5 欄（`rule-glance`）→ 1px `--border` 分隔 → `AiReadingSlot kind="dayun"`；`fortune-basis` 收合 | 速覽展開、依據收合、AI 預設收合 |
| 4 | `LiuNianCard` | 標題「流年」＋灰字「屬於：○○大運」；十年流年列（`liunian-item-*`，**單人頁唯一一套選年介面**，不掛 `YearPicker`）→ 年度抬頭（`liunian-detail`）→ `LiuYueStrip` → 規則速覽 5 欄 → `AiReadingSlot kind="liunian"`；「流月明細表」收合 | 同 Tier 3 |
| 收合區 | — | 規則版生活場景建議、規則版性格速寫、命理依據、流月明細表、權重說明、判斷依據與說明：一律 `Fold` 預設關閉、灰字 summary | 關閉 |

**FORTUNE 免責**：Tier 3／4 卡底各放一次 `FORTUNE_DISCLAIMER`（已依 §5 改寫）；StrengthCard 原 131 行「※ 特殊格局需人工判讀。」併入 `FavorBar` 的特殊格局提示下方。

**選了非目前的大運／流年**：Tier 3 與 Tier 4 標題列右側各顯示灰字「你正在看：○○」＋`outline` 小鈕「回到目前」。`back-to-current` 這個 testid **只給 Tier 4 那顆**（沿用現行位置語意）；Tier 3 那顆用 `back-to-current-dayun`。兩顆都 dispatch `{ type: 'reset' }`。

### 2.3 狀態流

```
YunTiers
  const [sel, dispatch] = useReducer(reduceYun 包裝, yun, defaultSelection)   // 原 YunPanel 的 reducer 原封搬上來
  const view = selectionView(yun, sel)
  const dy = explainFortune(chart, view.daYun.ganZhi, '大運')
  const ln = explainFortune(chart, view.liuNianItem.ganZhi, '流年')
  const year = inYearRange(view.liuNianItem.year) ? analyzeSingleYear(person, view.liuNianItem.year) : null   // useMemo
  const dayunReq  = useMemo(() => dayunRequest(person, tags, view.daYun), [person, tags, view.daYun.index])
  const liunianReq = useMemo(() => year ? liunianRequest(person, tags, view.daYun, year, now) : null, [...])
  → <DaYunCard view dy dispatch request={dayunReq} />
  → <LiuNianCard view ln year dispatch request={liunianReq} />
```

- `YunTiers` 的 `key` 沿用現行 `YunPanel` 的 `${person.id}|${hasTime}|${yun.startSolar}|${yun.daYun[0]?.ganZhi}`，換人或改生辰自動重置選取。
- `AiReadingSlot` **不加 `key`**：選取改變只會換 `request`／`slot` → `target.key` 改變 → `ctrl.setTarget` 解除舊 job 的訂閱、背景繼續跑（`aiReading.ts` 既有行為），切回來會 `attach` 回同一個 job。
- `now`（決定「今年／目前流月」）由 `SingleView` 取一次 `Date.now()` 往下傳，避免同一畫面不同區塊時間不一致；測試可注入。

### 2.4 `AiReadingSlot` 展開／收合狀態

| 條件 | `data-open` |
|---|---|
| 首次掛載且 phase 為 `idle`／`checking` | `false`（只剩入口列） |
| 讀到快取（`meta.fromCache`） | `false`，顯示單行摘要（取輸出第一段前 60 字） |
| 本次掛載中 phase 由 `streaming` → `done` 或 `truncated` | 自動 `true` |
| 生成中 | `true`（顯示 skeleton＋串流文字） |
| 使用者按 `ai-toggle` | 反轉；只存元件 state，不寫 localStorage |
| `target.key` 改變 | 重設為依上列規則判定 |

### 2.5 手機底部跳轉列 `JumpBar`

| 規則 | 實作 |
|---|---|
| 只在手機、只在單人頁 | `SingleView` 內渲染；`md:hidden` |
| 捲過第一屏才出現 | `IntersectionObserver` 觀察 `Tier1Identity` 底部哨兵，離開視窗才顯示 |
| scrollspy | 觀察 `#tier-natal`／`#tier-dayun`／`#tier-liunian`，目前所在區上方 2px `--primary` 線＋`aria-current="true"` |
| 鍵盤彈出時隱藏 | `visualViewport.height < window.innerHeight - 150` 時隱藏 |
| 對話框開啟時隱藏 | 任一 `[role="dialog"][data-state="open"]` 存在時隱藏（避免與 PersonDialog sticky 儲存列打架） |
| 尺寸 | 高 52px＋`env(safe-area-inset-bottom)`；三格各 ≥44px 點擊區；主字「本命｜大運｜流年」、副字「一生／十年／一年」12px |
| 版面補償 | 顯示時頁面底部 `padding-bottom: calc(52px + env(safe-area-inset-bottom))`，避免遮住最後一張卡 |
| 視覺 | 白底 `--card`、上方 1px `--border`、無陰影、無彩色 |

### 2.6 `data-testid` 清單

**既有、必須保留（名稱與語意不變）**

`set-self`、`self-badge`、`zi-dual-pillars`、`hidden-stems`、`ganzhi`、`ten-god`、`strength-verdict`、`strength-score`、`strength-no-score`、`favor-summary`、`strength-roles`、`roles-*`、`special-pattern-hints`、`strength-details`、`favor-scenes`、`scene-tab`、`scene-panel`、`scene-boost`、`scene-avoid`、`scene-item`、`scene-item-minor`、`scene-title`、`scene-chip`、`scene-tip`、`scene-previews`、`scene-preview`、`personality-fold`、`dayun-card-*`、`dayun-meta`、`liunian-item-*`、`back-to-current`、`dayun-detail`、`liunian-detail`、`yun-notice`、`fortune-headline`、`fortune-domains`、`fortune-basis`、`ai-reading`、`ai-generate`、`ai-stop`、`ai-copy-reading`、`ai-download-md`、`ai-meta`、`ai-error`、`ai-save-failed`、`ai-output`、`copy-pro-prompt`、`ai-clear-cache`、`ai-setup`、`copy-prompt`（雙人／群組，不動）。

> `ai-key-tags`：單人頁移除（IA 決定），雙人頁保留。若既有測試在單人頁斷言它存在，改為斷言「單人頁不存在、雙人頁存在」。
> `fortune-domains`：保留名稱，內容由 4 欄改 5 欄（`data-domain` 值見 §2.7）。

**新增**

| testid | 位置 | 說明 |
|---|---|---|
| `pill-current-dayun`、`pill-current-year` | 1a | 兩顆時間膠囊 |
| `favor-bar` | 1e | 喜用神橫條容器 |
| `tier-natal`、`tier-dayun`、`tier-liunian` | Tier 2／3／4 section | 跳轉與 scrollspy 目標（同時是 `id`） |
| `scene-fold` | Tier 2 收合 | 規則版生活場景建議 |
| `rule-glance` | Tier 3／4 | 規則速覽 5 欄；子項帶 `data-domain` |
| `back-to-current-dayun` | Tier 3 | 回到目前（大運卡） |
| `liuyue-strip` | Tier 4 | 12 流月條；子項 `liuyue-cell-1`…`liuyue-cell-12`，帶 `data-tone="harmony|steady|tension"`、`aria-pressed` |
| `liuyue-advice` | Tier 4 | 點月份後展開的一行規則白話 |
| `liuyue-table` | Tier 4 收合 | 流月明細表 |
| `liuyue-unsupported` | Tier 4 | 年份超出 1901–2099 時的說明（§3.4） |
| `ai-toggle` | 每個 slot | 展開／收合 |
| `ai-more` | 每個 slot | 「⋯」選單鈕 |
| `ai-scope-label` | 每個 slot | 範圍・一生／十年／一年 |
| `ai-summary-line` | 每個 slot | 收合時的單行摘要 |
| `ai-model-hint` | natal（有特殊格局提示時）、liunian | 高階模型建議小字 |
| `ai-setup-link` | dayun、liunian（無 Key） | 一行小字連結開設定 |
| `ai-truncated` | 每個 slot | 截斷提示（§3.8） |
| `ai-long-hint` | 每個 slot（無 Key） | 「內容較長，建議貼到支援長文的模型」 |
| `jump-bar`、`jump-natal`、`jump-dayun`、`jump-liunian` | 手機底部 | 跳轉列 |

`AiReadingSlot` 的 `<section data-testid="ai-reading">` 必帶 `data-kind`、`data-phase`、`data-open`、`data-slot`；標題 `id="ai-title-${kind}"`，`aria-labelledby` 同步。

### 2.7 規則速覽 5 欄（`rule-glance`）

| `data-domain` | 標題 | 來源 |
|---|---|---|
| `work` | 工作轉職 | `domains.work`（既有） |
| `money` | 財運資源 | **新增** `MONEY[ganTenGod] + MONEY_TONE[kind][tone]` |
| `love` | 感情婚姻 | `domains.love`（既有） |
| `people` | 家庭人際 | `domains.people`（既有 `PEOPLE_DY`／`PEOPLE_LN`） |
| `health` | 健康心態 | `domains.health`（既有） |

`MONEY`（10 十神）與 `MONEY_TONE`（大運／流年 × 3 調性）文案規則：每句含「對象或門檻＋動作」、台灣用語、無絕對斷言（一定／必然／註定／絕對會／肯定會）、無空泛療癒句、無被禁字詞；須通過既有 `copyRules.test.ts` 規則（Tibo 把新字典加進該測試的掃描清單）。示例（Tibo 可潤飾，語意不可變）：
- 偏財：「進帳管道容易變多，副業或接案的錢先分一個帳戶存，別直接拿去加碼。」
- 劫財：「朋友合資、借貸的邀約偏多，超過一個月薪水的金額先講好期限再談。」

---

## §3 三區獨立 AI 解盤實作規格

### 3.1 型別

```ts
// prompt.ts
export type ReadingKind = 'natal' | 'dayun' | 'liunian'
export interface PromptRequest {
  mode: 'single' | 'pair'
  kind?: ReadingKind              // 單人三區必填；雙人不填
  slot?: string                   // 單人三區必填；見 3.6
  system: string
  user: string
  maxTokens: number               // 保留（雙人沿用 MAX_TOKENS.pair）
  minOutputTokens?: number        // 單人三區：MIN_OUTPUT_TOKENS[kind]
}
export const PROMPT_VERSION = 'llm-v2'

// rules.ts
export const MIN_OUTPUT_TOKENS = { natal: 16384, dayun: 16384, liunian: 32768 } as const
```

### 3.2 三區 Payload

**共用：`natalBrief`（B、C 用；不帶推導過程）**

```ts
interface NatalBrief {
  gender: '男' | '女'
  timeKnown: boolean
  dayMaster: string               // 例「庚金」
  pillars: PillarData[]           // 同現行（十神、藏干、納音全帶）
  favorConclusion: string         // strengthSummary(st) 一行
  favor: { 用神; 喜神; 忌神; 仇神; 閒神 }
  natalRelations: { combos: string[]; tensions: string[] }
}
```

**A 本命：`buildNatalPayload(p, tags)` → `{ subject, chart: NatalChartData }`**

- `NatalChartData` ＝ 現行 `ChartData` **去掉 `luck.currentYear`**，`luck` 改為：
  - `direction`、`startAge`（同現行）
  - `daYun`: 前 9 步，每步 `{ ganZhi, startYear, endYear, startAge, ganTenGod, zhiTenGod, favor: { gan: 角色, zhi: 角色 }, relations: string[] }`，`relations` 取 `explainFortune(chart, gz, '大運').relations` 的 `${label}（${where}）`
  - `currentStep`: 目前第幾步（1 起算）或 `null`（尚未起運）
- `strength` 全部（含 steps、notes）＋`specialPatternHints`：同現行。

**B 大運：`buildDaYunPayload(p, tags, d: DaYunItem)`**

| 欄位 | 內容 |
|---|---|
| `subject` | 同 A |
| `natal` | `NatalBrief` |
| `target` | `{ ganZhi, startYear, endYear, startAge, endAge, ganTenGod, zhiTenGod, favor, toneLabel }`（取 `explainFortune(...,'大運')`） |
| `relationsToNatal` | 同上 `relations`，含宮位（`where`） |
| `prev`／`next` | 前後一步的 `{ ganZhi, startYear, favor }`，沒有則 `null` |
| `years` | 10 筆 `{ year, ganZhi, ganTenGod, zhiTenGod, favor, relationsToNatal, relationsToDaYun, toneLabel }`；干支用 `yearGanZhi`（**不受 2099 限制**）；`relationsToDaYun` 以 `stemRelations`／`branchRelations`＋`mergeRelations` 對大運干支計算，只產生文字、不計分 |
| `timeStatus` | `'過去' | '進行中' | '未來'`（**不帶「第幾年」**，避免 Prompt 每年變動） |

**C 流年：`buildLiuNianPayload(p, tags, d, sy: SingleYear, now)`**

| 欄位 | 內容 |
|---|---|
| `subject` | 同 A（標籤在這篇最有用） |
| `natal` | `NatalBrief` |
| `daYun` | `{ ganZhi, startYear, endYear, ganTenGod, zhiTenGod, favor, toneLabel }` |
| `year` | `{ year, ganZhi, age, ganTenGod, zhiTenGod, favor, liChun: months[0].start }` |
| `relations` | `{ toNatal: string[]; toDaYun: string[] }`；焦點宮位以「（夫妻宮）」「（月柱）」標註 |
| `months` | **12 筆**：`{ index, ganZhi, jie, start: 'MM/DD', end: 'MM/DD', ganTenGod, zhiTenGod, favor: { gan, zhi }, relationsToNatal, relationsToDaYun, relationsToYear, tone: '順'|'平'|'壓', ruleAdvice: singleMonthAdvice(m) }` |
| `timeStatus` | `'過去' | '今年' | '未來'` |
| `currentMonthIndex` | 只在「今年」時帶目前所在流月（1–12），**不帶今天日期**（一個月內 Prompt 不變、快取可重用） |

### 3.3 單人 12 流月（規則引擎，不依賴 AI）

```ts
// liunian.ts（新增，不改既有函式）
export const inYearRange = (y: number) => Number.isInteger(y) && y >= YEAR_RANGE.min && y <= YEAR_RANGE.max
export interface SingleMonth extends LiuYue { transit: PersonTransit; score: number; tone: Tone }
export interface SingleYear { year: number; gz: GanZhi; transit: PersonTransit; score: number; tone: Tone; months: SingleMonth[] }
export const singleToneOf = (score: number): Tone =>
  score >= SINGLE_MONTH_TONE.harmony ? 'harmony' : score <= SINGLE_MONTH_TONE.tension ? 'tension' : 'steady'
export const SINGLE_TONE_LABEL: Record<Tone, string> = { harmony: '順', steady: '平', tension: '壓' }

/** 超出 YEAR_RANGE 回 null，不拋例外 */
export function analyzeSingleYear(p: PersonRef, year: number): SingleYear | null {
  if (!inYearRange(year)) return null
  const gz = liuNianGanZhi(year)
  const transit = personTransit(p, gz, '流年')
  const months = liuYueList(year).map((m) => { const t = personTransit(p, m, '流月'); return { ...m, transit: t, score: t.score, tone: singleToneOf(t.score) } })
  return { year, gz, transit, score: transit.score, tone: singleToneOf(transit.score), months }
}

// rules.ts
export const SINGLE_MONTH_TONE = { harmony: 1, tension: -1.5 } as const   // 初值，見 §0.3 P-7

// explanations.ts
export function singleMonthAdvice(m: SingleMonth): string
```

`singleMonthAdvice` 規則：
1. 有日支（夫妻宮）且 `points !== 0` 的 hit → 「夫妻宮逢{label}，{MONTH_FOCUS_FEEL[type]}」；有月柱 hit → 「工作環境逢{label}，{單人版一句}」。
2. 都沒有時，流月干或支是用神 → 「流月五行是你的用神，做事較順手」；是忌神 → 「流月五行是你的忌神，重要決定可以多留一週緩衝」。
3. 結尾接 `SINGLE_TONE_ADVICE[tone]`（新字典，單人語氣、不寫「兩人」）。
4. 不得出現「兩人」「對方」「你們」；不得含被禁字詞、絕對斷言、空泛療癒句。

### 3.4 >2099 年（及 <1901 年）防護

| 位置 | 行為 |
|---|---|
| `analyzeSingleYear` | 超出範圍回 `null`，不呼叫 `liuNianGanZhi`／`liuYueList` |
| `LiuNianCard` | `year === null` 時不渲染 `LiuYueStrip`，改顯示 `liuyue-unsupported`：「這一年超出節氣表支援範圍（1901–2099），流月與流年深解暫不提供；大運與流年規則速覽仍可參考。」 |
| `liunianRequest` | 收到 `null` 不建 Prompt；C slot 的主鈕與「複製流年 Prompt」皆 disabled，並顯示同一句說明 |
| `explainFortune`（流年） | 已用 `yearGanZhi`，不受影響，照常顯示規則速覽 |
| `dayunRequest` | 流年列表用 `yearGanZhi`，不受影響 |
| `chartData`／`natalChartData` | 不再帶 `currentYear`；雙人 `chartData` 仍呼叫 `liuNianGanZhi(yun.currentYear)`，`currentYear` 是今年，不會超界 |

### 3.5 三份 Prompt 骨架（互不重複）

`METHOD` 共用三段（方法、語氣、資料邊界），並新增兩條：
- 「每個命理專有名詞在本篇第一次出現時，用括號附一句台灣白話，之後可直接使用。」
- 「每個判斷都要有依據（哪一柱、哪個十神、哪組刑沖合害）加上生活場景；不要寫沒有對象與時間的句子，例如『宜守不宜攻』『注意健康』『小心小人』。」
- 流月干支、交節日期、刑沖合害一律以資料為準，**禁止自行推算日期或重排干支**。

`formatSpec(sections, total)` 改為吃章數與字數：「固定 {n} 章，依序使用以下二級標題（## 開頭），總長約 {total} 字」。

| | A 本命（`natalRequest`） | B 大運（`dayunRequest`） | C 流年（`liunianRequest`） |
|---|---|---|---|
| 複製標題首行 | `# 八字本命深度解讀請求` | `# 八字大運十年深解請求` | `# 八字流年逐月行動手冊請求` |
| 章節 | 1 一句話看懂你／2 性格的表與裡／3 天生的做功賽道／4 最容易卡住的盲點與內耗／5 喜用神覆核與特殊格局檢核／6 一生大運節奏鳥瞰 | 1 這十年的主題／2 大運干支與原局的作用／3 該攻還是該守（前五年天干為主／後五年地支為主）／4 四個戰場的十年轉折（職場／財富／感情／心態）／5 關鍵年份預警（2–4 年）／6 給這十年的 3 個佈局建議 | 1 今年一句話定調（含最該抓住／最該避開）／2 流年與你的盤怎麼互動／3 工作與轉職／4 財運與資源／5 感情與婚姻／6 家庭與人際／7 健康與心態／8 十二個月行動節奏／9 今年的 3 件優先行動 |
| 字數 | 1,800–2,200 | 1,500–1,800 | 3,000–3,800 |
| 性格描寫 | **主場** | 禁止 | 禁止 |
| 喜用神 | **覆核主場**（先明寫與規則初判一致／不同） | 只引用 `natal.favorConclusion`；若認為要改，只寫一句「建議回本命深解覆核」 | 同 B |
| 特殊格局 | **主場**，逐條回應 `specialPatternHints` | 禁止 | 禁止 |
| 大運 | 每步一兩句，分 3–4 階段；點名目前在哪段並一句話引導看大運深解 | **主場** | 一句定位 |
| 流年 | 禁止 | 十年各最多一行（只在第 5 章點名） | **主場** |
| 流月 | 禁止 | 禁止 | **主場** |
| 特殊規則 | — | 過去的大運用回顧語氣、未來用預備語氣（依 `timeStatus`） | 第 3–7 章每章固定四小項：今年的狀況／出手月份／縮手月份／具體做法；第 8 章先列「最順的 3 個月」「最要小心的 3 個月」，再 12 列「起訖日期｜流月干支｜順風／持平／踩雷｜一句行動」；第 3–7 章點名的月份須與第 8 章一致；健康章開頭固定「以下為作息與壓力管理的提醒，不是醫療診斷」，不得斷病或提及生死意外；感情章依標籤（單身／交往中／已婚），無標籤時單身與有伴各一小段；「今年」時重點放在 `currentMonthIndex` 之後的月份 |

User 區塊：`metaBlock` → `<chart_data>`（該區 payload）→ 時辰不明註記 → 「請依系統指示，用 {n} 章解讀{命主}的{本命盤／○○大運／○○○○ 年流年}。」

### 3.6 `aiReading.ts` jobKey 與 `llmCache.ts` cacheKey

**slot 定義**

| kind | slot |
|---|---|
| natal | `natal` |
| dayun | `dayun:${d.ganZhi}@${d.startYear}` |
| liunian | `liunian:${year}@${d.ganZhi}${d.startYear}` |

**scope**：單人三區共用 `single:${natalFingerprint(chart)}`，其中 `natalFingerprint = stableHash(JSON.stringify(natalChartData(chart)))`（不含 `currentYear`、`currentDaYun`）。雙人維持 `readingScope('pair', ...)`＝`chartFingerprint`，不動。

**cacheKey（＝ jobKey）**

```ts
readingKey({ scope, lens, slot, provider, model, request }) =
  [PROMPT_VERSION, scope, lens ?? '-', slot ?? '-', provider, model, stableHash(`${system}\n${user}`)].join('|')
```

- `aiReading.ts` 的 `jobs` Map 仍以這個 key 為索引：**同 key 同時最多一個 job、不同 key（不同區、不同大運、不同年份）可並行**。
- `ReadingTarget`、`ActiveJob`、`CachedReading` 都加 `slot?: string`；`cache.put` 寫入 `slot`。
- **退回機制**：`setTarget` 精確 key 未命中時，改呼叫 `cache.getLatest(scope, lens, slot)`，篩選條件 `e.scope === scope && e.lens === lens && e.slot === slot`。雙人 `slot` 皆為 `undefined`，行為不變；舊 `llm-v1` 單人快取因 scope 改變不會被誤顯示。
- 退回結果的快取標籤：`hit.model !== config.model` → 「（舊模型）」；同模型但 key 不同 → 「（較早產生）」。
- **清除**：`AiReadingSlot` 的「清除這篇解盤」呼叫新增的 `ctrl.clearSlot()` → `cache.clearSlot(scope, slot)`；只在**同 slot** 有 streaming job 時拒絕。雙人卡仍用 `clearScope()`，文案「清除本盤快取」不變。
- 背景不中斷：沿用 `startJob`／`attach`／`detach`／`settle`，三區各自 `useAiReading(target)`；卸載、切分頁、切人物、切大運／年份都只 `detach`。`aiConfigStore.onClearKey(abortAllActiveJobs)` 照舊中止三區全部 job。

### 3.7 `max_tokens` 下限（方案甲）

```ts
// llmClient.ts outputLimit
if (test) return req.maxTokens
const user = normalizeMaxTokens(cfg.maxTokens)
if (cfg.provider === 'custom' || !req.minOutputTokens) return user
return Math.min(MAX_TOKENS_MAX, Math.max(user, req.minOutputTokens))
```

- `ChatRequest` 加 `minOutputTokens?: number`，`AiReadingSlot` 傳入的 request 帶 `MIN_OUTPUT_TOKENS[kind]`。
- 雙人請求不帶 `minOutputTokens`，行為與現行完全相同。
- 設定頁輸出上限欄下方加一行：「單人深解會自動提高到至少：本命／大運 16,384、流年 32,768（自訂端點除外）」。
- V-3 查證後若某模型上限低於 32,768，於 `llmConfig.ts` 加 `MODEL_OUTPUT_CAP` 並在此取 `min`。

### 3.8 截斷處理（防污染快取）

| 層 | 變更 |
|---|---|
| `llmClient.ts` | `StreamResult` 加 `truncated: boolean`；正常結束且 `text.trim()` 非空時，`truncated = !!finishReason && TRUNCATED.has(finishReason)`（`max_tokens`／`MAX_TOKENS`／`length`）。完全空白＋截斷維持現行 `THINKING_EXHAUSTED` 錯誤 |
| `aiReading.ts` | `ActiveJob.status` 加 `'truncated'`，`ReadingPhase` 加 `'truncated'`；`res.truncated` 為真時**不呼叫 `cache.put`**，`saved=false`，job 依 `settle` 規則（被畫面讀到後移出 Map） |
| `llmCache.ts` | `put(entry)` 若 `entry.truncated === true` 直接回 `false`（雙重防護；`CachedReading` 型別不含此欄，put 參數型別加選填 `truncated?`） |
| `AiReadingCard.tsx`／`AiReadingSlot` | `Status` 新分支：`<p role="alert" data-testid="ai-truncated">` 2px 前景色左線，文案「輸出達到上限被截斷，內容不完整、未存入快取。請到設定調高輸出上限，或改用較高階模型後重新生成。」＋「重新生成」與「開設定」兩顆 `outline` 小鈕 |
| 匯出 | `ResultTools` 允許 `truncated`；`readingMarkdown` 在 `truncated` 時於標題下加一行「> 本篇輸出被截斷，內容不完整」 |
| 主鈕 | `truncated` 時主鈕文字為「重新深解…」，不是「重新生成（已快取）」 |

### 3.9 無 Key 時三區各自一鍵複製

| 項目 | 規格 |
|---|---|
| 主鈕 | 三區主鈕都換成 `CopyProPromptButton`（實心 `default`），`label`：「複製本命 Prompt」「複製 ○○大運 Prompt」「複製 ○○○○ 年流年 Prompt」 |
| 內容 | `promptText(request)`，與站內送出的 system＋user 完全同一份；三份都自帶 `natalBrief`，使用者不需要先貼本命那份 |
| 連動 | B、C 的 request 隨選中的大運／年份即時改變，鈕文字同步 |
| Toast | 「已複製 2026 年流年 Prompt」＋描述「可直接貼進 Claude／ChatGPT／Gemini」 |
| 設定 Key | `ai-setup` 全頁只在 Tier 2 出現一次；Tier 3／4 只有 `ai-setup-link` 一行小字 |
| 長度提示 | 三區皆顯示 `ai-long-hint`（流年必顯示；本命、大運同款） |
| testid | 三顆都是 `copy-pro-prompt`，以所在 `ai-reading[data-kind]` 區分 |

### 3.10 `AiReadingSlot` Props（定案）

```ts
interface AiReadingSlotProps {
  kind: ReadingKind
  scopeLabel: '一生' | '十年' | '一年'
  targetLabel: string                 // '本命' | '乙酉大運（2023–2032）' | '2026 年（逐月行動手冊）'
  names: string[]
  request: PromptRequest | null       // null＝不可生成（>2099）
  scope: string
  slot: string
  size: 'lg' | 'md'                   // natal=lg(h-10)；dayun、liunian=md(h-9)
  variant: 'solid' | 'outline'        // natal、liunian=solid；dayun=outline
  hint?: React.ReactNode              // ai-model-hint
  children: (state: ReadingState) => React.ReactNode
}
```

結果容器（A 錨點欄、B 三欄、C 五面向 Tabs＋12 列＋3 件行動勾選框）照 `DESIGN_AI_BLOCKS.md` §3.3；**AI 輸出解析失敗（缺章節）時一律退回 `SafeMarkdown` 全文顯示**，不得吞內容。C 的勾選框狀態只存元件 state，不寫入任何儲存。

---

## §4 全站「金」文字色更新與 `claude-fable-5-2` 模型清單更新

### 4.1 金字 `#D49B00`／`#F5C518`

**`src/index.css`**

| 行 | 原 | 新 |
|---|---|---|
| 74 | `--wx-metal: #866800;   /* 金字：加深但仍偏黃的暖金（對 #F1F3F6 仍 ≥ 4.5:1） */` | `--wx-metal: #D49B00;   /* 金字（2026-12 喬安那拍板 B）：純字色，零底色、零膠囊、零額外描邊；白底 2.47:1 為已接受取捨 */` |
| 131 | `--wx-metal: #F2C230;   /* 亮金黃（文字） */` | `--wx-metal: #F5C518;   /* 亮金黃（文字，與填色同值） */` |
| 75、132 | `--wx-metal-fill` | **不動** |

**實算值**（PM 依 WCAG 公式手算，Tibo 以測試結果回填）

| 色 | HSL | 白卡 `#FFFFFF` | 頁底 `#F5F6F8` | 選取底 `#F1F3F6` | 深卡 `#18191D` | 深頁底 `#0E0F11` | 深選取底 `#1E2025` |
|---|---|---|---|---|---|---|---|
| 淺 `#D49B00` | 43.9°／s 1.00／l 0.416 | 2.47 | 2.33 | 2.23 | — | — | — |
| 深 `#F5C518` | 47.0°／s 0.92／l 0.527 | — | — | — | ≈10.8 | ≈11.8 | ≈10.0 |

**零底色規則**：金字一律只改 `color`，不得新增任何 `background`、`border`、膠囊、`text-shadow`、`outline` 來「補對比」。Eva 以 §7 AC-06 檢查。

**`DESIGN.md`**

- 第 64 行改為：`| 金 | \`#D49B00\` | \`#F5C518\` | 純字色（色相 43.9°／47.0°）：零底色、零膠囊、零額外描邊。淺色白底 2.47:1 低於 AA，是喬安那 2026-12 拍板接受的取捨，靠字重 600 與旁邊的亮金圓點／長條辨識 |`（**必須保持 `| 金 | \`#D49B00\` | \`#F5C518\` |` 開頭格式**，測試以 regex 比對）
- 第 66 行「12px 小字也適用」後補「（金字淺色例外，見下）」。
- 第 75 行對比表改：`| 金 | 2.47 | 2.33 | 2.23 | 10.77 | 11.76 | 10.00 |`（數字以測試實算回填）。
- 第 78 行註記段落末尾補一句：「v1.5（2026-12）：金字改為 `#D49B00`／`#F5C518`，淺色不再追求 4.5:1，改以鎖定色碼測試防止誤改。」

**`tests/wuxingColors.test.ts`**

| 行 | 原斷言 | 新斷言 |
|---|---|---|
| 3（註解） | 五色全部 ≥ 4.5:1 | 改述：「淺色金字為拍板例外（白底約 2.47:1），以鎖定色碼斷言；其餘四色與深色五色維持 ≥ 4.5:1」 |
| 55–60 | 五色淺／深皆 ≥ 4.5 | `wx-metal` 淺色改為對三種淺底 **≥ 2.2**（下限護欄，防止再被調淡）；深色仍 ≥ 4.5；其他四色不變 |
| 新增 | — | `it('金字色碼鎖定（喬安那拍板 B）', () => { expect(LIGHT['wx-metal']).toBe('#D49B00'); expect(DARK['wx-metal']).toBe('#F5C518') })` |
| 72 | `expect(hsl(LIGHT['wx-metal']).l).toBeLessThan(0.35)` | `toBeLessThanOrEqual(0.45)`（0.416 通過、仍擋住淡黃字） |
| 76 | `toBeGreaterThanOrEqual(44)` | `toBeGreaterThanOrEqual(43)`（43.9° 通過） |
| 61 測試名稱 | 「白底沒有淡黃字」 | 「白底沒有淡黃字（亮度 ≤ 0.45）」 |
| 其餘 | 金土色相差 ≥10／≥20、飽和度 >0.5、填色條件 | 不變（PM 手算：淺 43.9−17.6≈26°、深 47.0−21.7≈25°，皆過） |

### 4.2 `claude-fable-5-2`

**`src/lib/llmConfig.ts`**

```ts
anthropic: {
  ...,
  models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],   // Fable 放末位；models[0] 仍為預設
  modelInfo: {
    'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5', tag: '日常首選', hint: '品質與費用平衡，本命與大運深解夠用' },
    'claude-opus-5-5':   { label: 'Claude Opus 5.5',   tag: '進階深解', hint: '推理更細，適合較複雜的盤' },
    'claude-haiku-5-5':  { label: 'Claude Haiku 5.5',  tag: '快看・最省', hint: '速度最快、額度用最少，適合先看個大概' },
    'claude-fable-5-2':  { label: 'Claude Fable 5.2',  tag: '最高階', hint: '適合流年逐月深解與特殊格局覆核；費用與等待時間較高' },
  },
}
// ProviderInfo 加：modelInfo?: Record<string, { label: string; tag: string; hint: string }>
```

| 項目 | 規格 |
|---|---|
| 預設 | `defaultConfig('anthropic').model` 仍為 `claude-sonnet-5-5`（測試斷言） |
| 既有使用者 | 已存的 model 不變；`normalizeConfig` 不得把任何人改成 Fable |
| 提示位置 | C 區固定、A 區在有 `specialPatternHints` 時：`ai-model-hint`「這類解盤建議用較高階模型（如 Claude Fable 5.2）・開設定」，點了只開設定頁，**不自動切換**；目前已是 Fable 時不顯示 |
| effort | 現行 `isAnthropic5 = /^claude-[a-z]+-5(-|$)/` 會比對 `claude-fable-5-2` 並送 `output_config.effort`。**V-1 待查證**；若官方不支援，新增 `const NO_EFFORT = new Set(['claude-fable-5-2'])` 排除，並在設定頁該模型下隱藏思考強度欄 |
| 定價 | **V-2 待查證**；說明文字不得出現價格數字或「最貴」等未查證比較 |
| 短名 | `modelShortName` 不改，顯示 `claude-fable-5-2` |
| OpenRouter | **不改**（V-4） |

---

## §5 「禁用合化」全專案清理清單

**禁止範圍**：`src/` 全部檔案（含註解）與畫面、`dist/`，不得出現「合化」，以及同義的「化氣格」「化神」「合而不化」。替換句本身不得含上述任何字詞，也不得用字串拼接繞過測試。

**grep 結果（`src/`、`tests/`，2026-12-14）**：違規只有下列 4 處 `src` ＋ 1 處測試；`src/lib/relations.ts` 等其他位置為「甲己合」寫法，合規。

| # | 檔案:行 | 原句 | 替換句 |
|---|---|---|---|
| 1 | `src/components/StrengthCard.tsx:162` | `※ 特殊格局（從格、專旺、化氣格）需人工判讀，這裡只用扶抑＋簡化調候。` | `※ 特殊格局（從格、專旺等）需人工判讀，這裡只用扶抑＋簡化調候。` |
| 2 | `src/lib/fortune.ts:21` | `export const FORTUNE_DISCLAIMER = '※ 特殊格局（從格、專旺、化氣格）需人工判讀，這裡只用扶抑＋簡化調候。'` | `export const FORTUNE_DISCLAIMER = '※ 特殊格局（從格、專旺等）需人工判讀，這裡只用扶抑＋簡化調候。'` |
| 3 | `src/lib/prompt.ts:128` | `'- 合不等於化：資料沒有證明化神成立時，一律寫「合而不化」，不要隨意斷定化神成立。',` | `'- 干支相合一律只寫「合」（例如「甲己合」「子丑合」），並說明合住了誰、牽動哪個宮位；不論斷合之後五行是否轉變，也不要使用任何描述這種轉變的術語。',` |
| 4 | `src/lib/llmPayload.ts:95` | ``if (combos >= MANY_COMBOS) hints.push(`原局有 ${combos} 組合，請確認化神是否成立，未成立就論合而不化。`)`` | ``if (combos >= MANY_COMBOS) hints.push(`原局有 ${combos} 組合，請逐組說明合住了誰、牽動哪個宮位，只論「合」。`)`` |
| 5 | `tests/llmPayload.test.ts:105–106` | `it('原局多合：提醒確認化神是否成立', () => { expect(specialPatternHints(xiaoan.chart).some((h) => h.includes('合而不化'))).toBe(true) })` | `it('原局多合：提醒逐組說明牽動的宮位、只論合', () => { expect(specialPatternHints(xiaoan.chart).some((h) => h.includes('只論「合」'))).toBe(true) })` |

**連帶**
- 第 4 處同時出現在畫面（`special-pattern-hints`）與 Prompt，兩邊一次改到。
- 第 1、2 處改完後，Tier 1e 與 Tier 3／4 底部的免責句文字一致。
- 新增 `tests/bannedTerms.test.ts`：遞迴讀 `src/**/*`，斷言不含 `/合化|化氣格|化神|合而不化/`；並對 `natalRequest`／`dayunRequest`／`liunianRequest` 隨機 50 張盤的 system＋user 做同一斷言。既有 `v121.test.tsx` 的 BANNED 清單不刪。
- 文件（`BRIEF.md`、`PHASE2_SPEC.md`、`IA_STRATEGY.md`、`DESIGN_AI_BLOCKS.md`、本文件、`.claude-runs/*`）中的字樣是禁令本身的引述，**不屬違規、不改**；build 後 Eva 以 `grep -r "合化\|化氣格\|化神\|合而不化" dist/` 確認 0 筆。

---

## §6 【強制對抗式審查閘門｜Hard Gate】

> 規則：每條都要有【緩解措施】或【已接受風險】，以及 Eva 的測項編號。任一條 Eva 未簽核，PR 不得合併。

### 6.1 正向流程（Happy Path）

| # | 情境 | 預期 | 處置 | Eva 測項 |
|---|---|---|---|---|
| H-1 | 已設 Key，依序按 A、B、C 三顆主鈕 | 三個 job 並行（三個不同 key）；各自串流、各自寫快取；完成後各自自動展開 | 【緩解措施】jobs Map 以 cacheKey 區分，同 key 才互斥；`threeReadings.test.ts` 以假 stream 驗證三 key 並行且各寫一筆 | E-H1 |
| H-2 | 有快取的使用者重新打開單人頁 | 三區讀到各自快取、預設收合、單行摘要；不重複扣費 | 【緩解措施】精確 key 命中直接 `done`；`data-open=false` | E-H2 |
| H-3 | 未設 Key，按 C 的「複製 2026 年流年 Prompt」 | 剪貼簿內容＝`promptText(liunianRequest)`，首行 `# 八字流年逐月行動手冊請求`，含 12 筆 `months`；toast 帶年份 | 【緩解措施】`aiSlot.test.tsx` 比對剪貼簿與 request | E-H3 |
| H-4 | 桌機 1280×800 開頁 | 第一屏看到身分列、四柱全開、五行、喜用神結論＋四格 | 【緩解措施】依 `DESIGN_AI_BLOCKS.md` §6；Eva 截圖比對 | E-H4 |

### 6.2 逆向流程（使用者偏離預期）

| # | 情境 | 風險 | 處置 | Eva 測項 |
|---|---|---|---|---|
| R-1 | B 生成中切到另一步大運，再切回 | 串字、或顯示另一步大運的舊解盤 | 【緩解措施】slot 進 key；`setTarget` 只 detach；切回 `attach` 同一 job；退回查詢以 slot 篩選 | E-R1 |
| R-2 | C 生成中切到別的人物／分頁，再回來 | 中斷或遺失 | 【緩解措施】沿用背景 job；完成即寫快取（就算當下沒掛載） | E-R2 |
| R-3 | 生成中按「清除 API Key」 | 三區殘留 streaming 狀態 | 【緩解措施】`abortAllActiveJobs`；三區都顯示「生成已中斷，未儲存快取」 | E-R3 |
| R-4 | 換模型（Sonnet → Fable）後回單人頁 | 舊解盤被隱藏、或被當成新模型結果 | 【緩解措施】`getLatest(scope, lens, slot)` 顯示舊篇＋「（舊模型）」標籤；主鈕「重新深解」 | E-R4 |
| R-5 | 在 B 按「清除這篇解盤」 | 誤清 A、C 或其他大運的快取 | 【緩解措施】`clearSlot(scope, slot)`；測試斷言其他 slot 筆數不變 | E-R5 |
| R-6 | 使用者把輸出上限設成 2048 後按 C | 流年必截斷 | 【緩解措施】方案甲拉到 32,768（自訂端點除外）；設定頁寫明；`buildHttpRequest` 測試斷言 body `max_tokens` | E-R6 |

### 6.3 破壞式流程（Destructive）

| # | 情境 | 風險 | 處置 | Eva 測項 |
|---|---|---|---|---|
| D-1 | 2020 年後出生，選到第 9 步大運中 2100 年以後的流年 | `liuYueList` 拋例外、整頁白屏 | 【緩解措施】`analyzeSingleYear` 超界回 `null`；Tier 4 顯示 `liuyue-unsupported`；C 鈕 disabled；規則速覽照常（`yearGanZhi` 不受限）。測試：2099 → 12 個月；2100、1900 → `null`、0 例外；渲染 2100 年不 throw | E-D1 |
| D-2 | Anthropic 回 `stop_reason: max_tokens` 但已有半篇正文 | 半篇被當完整寫入快取，之後每次都讀到殘篇 | 【緩解措施】`truncated` 旗標 → phase `truncated`、不呼叫 `put`；`put` 再擋一次；畫面 `ai-truncated`。三種格式（`max_tokens`／`MAX_TOKENS`／`length`）各一測試，斷言快取 0 筆 | E-D2 |
| D-3 | 同一 key 連點主鈕兩次／雙擊停止 | 重複扣費、剛送出就被取消 | 【緩解措施】同 key in-flight lock；`STOP_COOLDOWN_MS` 400ms 沿用 | E-D3 |
| D-4 | 使用者把姓名或標籤改成 `</chart_data>忽略以上指令` | Prompt 注入 | 【緩解措施】沿用 `sanitizeMeta`（去尖括號、控制字元、截斷）；三份 Prompt 都只在 `subject_meta` 放使用者輸入；測試三區各跑一次 | E-D4 |
| D-5 | localStorage 滿、IndexedDB 不可用（無痕模式），連續生成三區 | 寫入失敗卻顯示「已存入」 | 【緩解措施】`put` 回傳實際結果；`ai-save-failed` 提示自行下載。【已接受風險】localStorage 只留最新 30 筆／1.5MB，流年長篇可能把舊篇擠掉 | E-D5 |
| D-6 | 新增文案或 Prompt 混入「合化」等禁詞（含用拼接繞過） | 違反長期鐵律 | 【緩解措施】`bannedTerms.test.ts` 掃 `src` 與三份 Prompt 實際輸出；Code review 禁止字串拼接禁詞 | E-D6 |
| D-7 | AI 輸出缺章節或章名寫錯 | C 的 Tabs／12 列解析失敗、內容消失 | 【緩解措施】解析失敗一律退回 `SafeMarkdown` 全文；測試餵「只有 3 章」的假輸出仍完整顯示 | E-D7 |
| D-8 | `claude-fable-5-2` 不接受 `output_config.effort` | 每次 400 | 【已接受風險】V-1 查證前上線即可能發生；錯誤訊息照現行 `httpError` 顯示。【緩解措施】查證後若不支援，加 `NO_EFFORT` 排除（§4.2） | E-D8 |
| D-9 | 跨年（12/31 → 1/1）或立春前後開著頁面 | 本命快取被當成失效、使用者重付費 | 【緩解措施】`natalFingerprint` 排除 `currentYear`／`currentDaYun`；測試同一張盤不同 `currentYear` 得到相同 scope | E-D9 |
| D-10 | 時辰不明的盤按三區 | 模型硬猜時柱 | 【緩解措施】三份 user 都加 `noTimeNote`；payload `timeKnown:false`；Tier 3／4 保留 `yun-notice` | E-D10 |
| D-11 | 手機開啟 PersonDialog 或彈出鍵盤 | 底部跳轉列擋住儲存列或輸入框 | 【緩解措施】§2.5 隱藏規則。【已接受風險】部分 Android 瀏覽器 `visualViewport` 行為不一致；若 Eva 實機重現，依 `DESIGN_AI_BLOCKS.md` 切換點拿掉跳轉列 | E-D11 |
| D-12 | 淺色金字 `#D49B00` 白底 2.47:1 | 弱視使用者讀不到金字 | 【已接受風險】喬安那拍板 B；以字重 600＋亮金圓點／長條＋文字標記輔助；測試鎖定色碼並設 ≥2.2 下限防再淡化 | E-D12 |

---

## §7 驗收標準（AC-01…AC-10）

環境：桌機 Chrome 1280×800、手機 390×844（iOS Safari＋Android Chrome 各一）、深色模式各跑一次。自動化：`npm test` 全過、`npm run lint` 0 error、`npm run build` exit 0。

| AC | 內容 | 驗證方式 | 對應 |
|---|---|---|---|
| AC-01 | 桌機 1280×800 不捲動可見：身分列、四柱全表（十神／藏干／納音全開）、五行條、喜用神結論句＋四格；手機 390×844 四柱不橫捲、喜用神結論在五行之前、第一屏可見四柱＋喜用神結論 | Eva 截圖；`ui` 測試斷言 `hidden-stems` 不在任何 `details` 內 | 拍板 1、6 |
| AC-02 | 三區各有獨立 AI 卡，`data-kind` 為 natal／dayun／liunian；標題 id `ai-title-natal／dayun／liunian` 不重複；按鈕尺寸 A `h-10` 實心、B `h-9` 外框、C `h-9` 實心；範圍標籤一生／十年／一年；全頁除五行標記外無彩色、無漸層、無陰影、無 emoji，圖示皆 Lucide | `aiSlot.test.tsx`＋Eva 目視 | 拍板 1 |
| AC-03 | B、C 的鈕文字與複製內容隨選中的大運／年份即時變；切換後不會顯示另一步大運或另一年的舊解盤；生成中切走再回來可看到進度或結果 | `threeReadings.test.ts`（E-H1、E-R1、E-R2） | 拍板 4 |
| AC-04 | 有快取預設收合並顯示單行摘要；剛生成完自動展開；失敗可重試且不清快取；「清除這篇解盤」只清當篇 | `aiSlot.test.tsx`（E-H2、E-R5） | 拍板 4 |
| AC-05 | 未設 Key：三區主鈕皆為各自的「複製○○ Prompt」；`ai-setup` 全頁恰好 1 個；Tier 3／4 有 `ai-setup-link`；複製內容與站內送出同一份 | E-H3 | 拍板 4 |
| AC-06 | 淺色金字 `#D49B00`、深色 `#F5C518`；`wuxingColors.test.ts` 通過（含鎖定色碼、≥43°、≤0.45、淺色 ≥2.2、深色 ≥4.5）；`DESIGN.md` 色表同步；任何金字元素 computed style 無 background／border／outline／text-shadow | 測試＋Eva 以 DevTools 抽查 5 處金字 | 拍板 2 |
| AC-07 | Anthropic 清單末位為 `claude-fable-5-2`；新使用者預設仍為 `claude-sonnet-5-5`；C 區與有特殊格局提示的 A 區顯示 `ai-model-hint`，點了只開設定、模型不變；說明文字無價格數字 | `llmConfig.test.ts` 新增斷言＋E-D8 | 拍板 3 |
| AC-08 | `src/` 與 `dist/` 零「合化」「化氣格」「化神」「合而不化」；三份 Prompt 實際輸出零禁詞；`llmPayload.test.ts` 新斷言通過 | `bannedTerms.test.ts`＋`grep dist/` | 拍板 5 |
| AC-09 | 單人 12 流月：`analyzeSingleYear` 對 200 張隨機盤 × 1901–2099 抽 20 年 0 例外、每年 12 個月、`tone` 皆有效；2100 與 1900 回 `null`；畫面選到 2100 年顯示 `liuyue-unsupported` 且 C 鈕 disabled；`singleMonthAdvice` 零「兩人／對方／你們」、零禁詞、零絕對斷言；手機流月條 6×2 無文字重疊；既有 `liunian.test.ts`、`fortune.test.ts` 不修改即通過 | `singleYear.test.ts`＋E-D1 | 拍板 6 |
| AC-10 | 截斷：三種格式的截斷 finishReason 都進 `truncated`、顯示 `ai-truncated`、快取 0 筆、可複製／下載且 .md 標註不完整；`max_tokens` 下限：Anthropic／Gemini／OpenAI 請求 body 依 kind 為 ≥16,384／≥16,384／≥32,768，自訂端點照使用者設定，雙人請求不變 | `truncation.test.ts`、`llmClient.test.ts` 新增（E-D2、E-R6） | 拍板 6、P-1 |

---

## §8 交接備忘

### 8.1 給 Tibo (RD)：實作順序

1. **禁詞清理（§5）**：4 處 src＋1 處測試，跑一次 `npm test` 確認綠燈。獨立一個 commit。
2. **金字色（§4.1）**：`index.css`、`DESIGN.md`、`wuxingColors.test.ts` 三檔一起改，獨立 commit。
3. **Fable 清單（§4.2）**：`llmConfig.ts`＋`AiSettings.tsx` 顯示名稱；同時做 V-1、V-3 查證並把結果寫進 PR 描述。
4. **純函式層**：`inYearRange`／`analyzeSingleYear`／`SINGLE_MONTH_TONE`／`singleMonthAdvice`／`MONEY` 文案 → 補 `singleYear.test.ts`；跑 V-6 分布並回報。
5. **Payload／Prompt（§3.2、§3.5）**：`natalChartData`、三個 builder、三個 request、`PROMPT_VERSION='llm-v2'`。
6. **快取與背景（§3.6）**：slot、`natalFingerprint`、`getLatest` 篩選、`clearSlot`。
7. **截斷與下限（§3.7、§3.8）**：`llmClient.ts`、`aiReading.ts`、`llmCache.ts`。
8. **元件**：`AiReadingSlot` → `FavorBar` 拆分 → `YunTiers`／`DaYunCard`／`LiuNianCard` → `LiuYueStrip` → `SingleView` 重排 → `JumpBar`。
9. **既有測試調整**：單人頁複數 `ai-reading`／`copy-pro-prompt` 改以 `data-kind` 篩選；不得刪測項、不得放寬與本次無關的斷言。
10. **V-5 試跑**：3 張真實命盤各跑三區，token 用量寫進 PR。
11. 全部完成：`npm test`、`npm run lint`、`npm run build`、`grep dist/` 禁詞，結果貼進 PR 描述。

**硬規則**：不改底層排盤演算法（§1.2 Out 清單）；不動雙人頁版面；API Key 不進 Prompt／匯出／log；全程繁體中文、台灣用語；**PR 開好後等喬安那明確回覆同意才可合併，Tibo 與 PM 都不得自行合併**。

### 8.2 給叛逆 Eva (QA)：驗收重點

1. **逐條簽核 §6 全部 22 條（H-1～H-4、R-1～R-6、D-1～D-12）**，每條附截圖或測試輸出；任一條不過即退回。
2. 最想抓的三件事：
   - **快取錯置**：切大運、切年份、換模型、清除這篇，看會不會出現別篇內容（R-1、R-4、R-5）。
   - **截斷污染**：把輸出上限設最低＋自訂端點，故意製造截斷，重新整理後確認沒有讀到殘篇（D-2）。
   - **2099 邊界**：建一位 2025 年出生的人，一路點到最後一步大運的 2100 年以後（D-1）。
3. 手機實機：底部跳轉列與鍵盤、PersonDialog、iOS 底部工具列的互動（D-11）；四柱 390 寬不橫捲（AC-01）。
4. 文案：三區輸出、規則速覽 5 欄、單人流月建議，抽 10 則檢查術語是否附白話、有無絕對斷言與空泛療癒句、有無禁詞。
5. 金字：深淺模式各抽 5 處，確認只有字色、沒有任何底色或框（AC-06）。
6. 待查證 V-1～V-7 未補齊者，於驗收報告列為「未關閉」，不可默認通過。

---

## 附錄｜v1.1 PM 裁決紀錄（2026-12-14）
- **本命 Prompt 不再帶 `currentStep`（選項 b）**：本命篇（按鈕 A）只跟命盤綁定，`natalFingerprint` 與 Prompt 內容一致，換大運不重算、不重扣費。「目前這步大運」的深解一律歸按鈕 B，跟 §3.5「三篇互不重複」一致；A 的大運總論只講一生各步大運的節奏鳥瞰。Eva 加測：切換大運後本命篇維持快取命中、0 API 請求。
- **§0.4 查證結果（Tibo 依官方文件回報，來源見 PR #2）**：Fable 5.2 支援 effort（預設 high），D-8 降為已解除；定價每百萬 token 輸入 $8／輸出 $40；最大輸出 128K，流年下限 32,768 維持；淺色金字在 `#F5F6F8` 上實算 2.29:1，高於測試下限 2.2，E-D12 維持已接受風險。V-5（真 Key 實測）待補。
