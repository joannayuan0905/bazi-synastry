# 八字・合盤 設計系統

鎖定方向：**淺色＝Scheme 1 冷白極簡（預設）**、**深色＝Scheme 3 沉靜深灰**、**四柱字形＝Scheme 2 的襯線字**。
所有 token 定義在 `src/index.css`（`:root` / `.dark`），元件只引用變數，不寫死色碼。

## 原則

1. **90 / 8 / 2**：90% 中性（底色、卡片、1px 細框、墨色文字）；8% 安靜的五行語意色；2% 焦點色，只給主要按鈕與作用中分頁底線。
2. **五行色只上在墨上**：天干地支字形、6px 圓點、6px 圓角細條、小圖表區段（雷達頂點）。**不用**彩色格底、粉彩填色、粗邊框。
3. **格子保持中性**：四柱格＝表面色＋1px 邊框；日柱只用 `--day-bg` 與稍深的 `--day-border` 區別。字旁 faint 小字標五行，色盲也看得懂。
4. **一色一義**：分數與加減數字一律 foreground 全墨＋600/700 字重＋`tabular-nums`，不上色；和諧／緊張、偏弱／偏旺靠文字、方向與字重表達，不另用紅綠。
5. 層級靠字級、字重、留白，不靠顏色。
6. **三層表面**：極淺冷灰頁底 → 純白卡片＋1px 細框 → 卡片內列與列之間 `--divider` 淡分隔線。不加陰影、不用彩色卡片。

## Light tokens（Scheme 1）

| Token | 值 | 用途 |
|---|---|---|
| `--background` | `#F5F6F8` | 頁面底色（極淺冷灰）、側欄 `--sidebar` 同色 |
| `--card` / `--popover` | `#FFFFFF` | 卡片、頁首、對話框、輸入框 |
| `--sidebar` / `--sidebar-accent` | `#F5F6F8` / `#FFFFFF` | 左側人物欄／選取列（白卡） |
| `--foreground` | `#111827` | 主要文字 |
| `--muted-foreground` | `#6B7280` | 次要文字、分數加減 |
| `--faint` | `#9CA3AF` | 柱位、五行備援小字 |
| `--border` / `--input` | `#E2E5EB` | 1px 細框 |
| `--divider` | `#ECEEF2` | 卡片內列與列之間的淡分隔線（`border-divider` / `divide-divider`） |
| `--muted` / `--accent` / `--secondary` | `#F1F3F6` | hover、籤底 |
| `--track` | `#EEF0F3` | 長條底軌 |
| `--day-bg` / `--day-border` | `#F7F8FA` / `#C9CED6` | 日柱 |
| `--primary` / `--primary-foreground` | `#18181B` / `#FFFFFF` | 唯一焦點：主要按鈕、分頁底線、選中籤 |
| `--destructive` | `#B42318` | 只用在刪除確認 |

## Dark tokens（Scheme 3）

| Token | 值 |
|---|---|
| `--background` | `#0E0F11`（底色深一階，不用純黑） |
| `--card` / `--popover` | `#18191D`（卡片、頁首） |
| `--sidebar` / `--sidebar-accent` | `#0E0F11` / `#18191D` |
| `--divider` | `#24262B` |
| `--foreground` | `#ECEEF2` |
| `--muted-foreground` | `#8E94A0` |
| `--faint` | `#5F6570` |
| `--border` / `--input` | `#26282E` / `#2E3036` |
| `--muted` / `--accent` / `--secondary` | `#1E2025` |
| `--track` | `#24262C` |
| `--day-bg` / `--day-border` | `#1C1D22` / `#363943` |
| `--primary` / `--primary-foreground` | `#EAECEF` / `#0E0F11`（象牙白按鈕） |

## 五行墨色

唯一來源：`--wx-wood / --wx-fire / --wx-earth / --wx-metal / --wx-water`。
`src/components/charts.tsx` 的 `WX_COLOR` 只是指向這些變數；四柱字形、藏干、十神文字、大運／流年／流月干支（`shared.tsx` 的 `GanZhi`，每字帶 `data-wx`）、五行長條、群組雷達、五行共鳴分佈圖（合盤＋盲測共鳴卡共用 `ResonanceChart`）、本命性格區塊都經過它，不另寫色碼。

| 五行 | Light | Dark | 說明 |
|---|---|---|---|
| 木 | `#1F7A53` | `#5CB88A` | 墨綠 |
| 火 | `#C24136` | `#E07368` | 朱紅 |
| 土 | `#7A4B2A` | `#C08457` | 焦糖褐，和金一眼可分 |
| 金 | `#8A6300` | `#E2B93B` | 暖黃深琥珀（非灰、非霓虹、非淡黃）；淺色取到 `#F1F3F6` 選取底仍 ≥ 4.5:1 的深度 |
| 水 | `#1D5FA8` | `#6CA4DC` | 靛藍 |

對比（WCAG，`tests/wuxingColors.test.ts` 直接從 `index.css` 讀色值實算；12px 小字也適用）：

| 五行 | 白卡 `#FFFFFF` | 頁底 `#F5F6F8` | 選取底 `#F1F3F6` | 深色卡 `#18191D` | 深色頁底 `#0E0F11` | 深色選取底 `#1E2025` |
|---|---|---|---|---|---|---|
| 木 | 5.29 | 4.90 | 4.76 | 7.26 | 7.92 | 6.74 |
| 火 | 5.12 | 4.73 | 4.60 | 5.71 | 6.23 | 5.29 |
| 土 | 7.32 | 6.77 | 6.59 | 5.59 | 6.10 | 5.18 |
| 金 | 5.43 | 5.02 | 4.89 | 9.40 | 10.26 | 8.72 |
| 水 | 6.45 | 5.97 | 5.80 | 6.68 | 7.29 | 6.19 |

（舊金色 `#9A6F00` 對 `#F1F3F6` 只有 4.06:1，十神去掉底色後撐不住，所以加深到 `#8A6300`；`#B8860B` 這類淡黃在白底只有 3.3:1，不用。）

**十神文字**（`TenGodTag`）：四柱主星十神、藏干十神、大運／流年解說卡的天干／地支十神、本命性格區塊，依對應天干（地支取本氣）的五行上字色，**純彩色文字、無底色塊、無圓角膠囊**。層級靠字級與粗細：四柱主星 14px／600、藏干 12px／400、解說卡與本命性格跟隨內文／500。盲測結果卡不顯示十神。

**干支文字**（`GanZhi`）：大運卡、流年列、流年合盤標題、快速年份按鈕、流月節奏條、流月表、解說卡標題，一字一色並帶 `data-wx`。選取狀態不用深色填底（五行字在 `bg-primary` 上對比不足）：選中＝`bg-muted`＋前景色外框；已過的大運只把歲數／年份小字降透明度，干支大字維持 100%。

## 字體

- **介面**：無襯線 `Inter, "Noto Sans TC", "Noto Sans CJK TC", "PingFang TC", "Microsoft JhengHei", system-ui`。標題用字重（600）而不是換字體。
- **四柱字形**：`.glyph` → `--glyph-font: "Noto Serif TC", "Noto Serif CJK TC", "Source Han Serif TC", serif`，`--glyph-weight: 600`（`@fontsource/noto-serif-tc/600.css`）。
  只用在天干地支：單人四柱表、雙人／群組明細的迷你四柱、大運、流年干支（單人流年列、流年合盤標題「2026 丙午年」、流月）、五行共鳴分佈圖的五行字。其他文字一律無襯線。

## 元件規則

- **卡片**（`Panel`）：`bg-card`＋1px `border`，圓角 10px，不加陰影。區塊標題 14px／600，右側說明 11–12px muted。
- **四柱格**（`MiniChart`、`PillarTable`）：中性格、字形上五行色、旁註 faint 五行字；日柱用 day token。列與列之間用 `--divider`；藏干列頂端對齊（`align-top`），1–3 個藏干由上往下排。
- **本人徽章**（`SelfBadge`）：中性細框小字「本人」，不上色。側欄每列與單人命盤標題旁都有「設為本人／取消本人」。
- **按鈕**：主要動作（複製 AI Prompt、存入清單、儲存）用 `primary`；次要（儲存報告、匯出入）用 `outline`；工具列圖示用 `ghost`。
- **分頁**：line 變體，作用中＝600 字重＋2px 前景色底線。合盤頁最上方的「關係視角」（伴侶／工作同事／生意合夥／家人朋友）用 default 變體的 4 格等寬 segmented 按鈕，和下方「命盤合盤／流年合盤」底線分頁區分；手機 390 寬一排放得下。
- **本命性格與天生格局**（`PersonalityCard`）：個人命盤第一個 Panel。命理名詞列（日主字用五行色）→ 一句白話 hook（`text-lg`）→ 3 個語意化 `<section>`（桌機 3 欄、中間 1px `divider` 直線；手機 1 欄），每段底下收合「命理依據」。不做浮起小卡。
- **關係視角答案**：4 段問答（桌機 2×2、手機 1 欄），以 `divider` 細線分隔，不做浮起卡片；每段：問題（小字灰）→ 答案 → 可以做的事 → 收合「命理依據」。干支綜合分縮成右上角一行小字。
- **五行共鳴分佈圖**（`ResonanceChart`）：雙人疊圖五角雷達（A＝前景色 1.5px 實線、B＝muted 1.25px `3 2` 虛線）＋木火土金水長條。盲測 `layout="side"` 一律並排、1 條長條；合盤 `layout="responsive"` 桌機並排、手機上雷達下長條，2 條長條（A 實心、B 同色 1.5px 虛線外框）。狀態文字純文字：★黃金互補 600 前景色、踩到忌神 `destructive`，其餘 muted，不加底色。
- **人物拖曳排序**：每列最左 `GripVertical` 把手（14px，faint → hover foreground，`cursor-grab`）。拖曳中被拖的列 60% 不透明並在新位置畫 2px 前景色插入線。篩選中隱藏把手並提示「清除篩選後可拖曳排序」。
- **標籤籤**（`TagChip`）：中性外框小籤，選中＝實心 primary。側欄人物的標籤只顯示為 muted 小字。
- **熱力矩陣**：前景色與卡片色 `color-mix` 的灰階，分數越高墨越重，深淺主題通用。
- **流月節奏條**：緊張＝前景色、和諧＝muted、平穩＝faint，另以上下方向與文字標示。
- **覆蓋層**：Dialog / Sheet / Drawer 讀 `--popover`，遮罩深色模式加深為 `black/50`；Toast（sonner）跟隨主題。

## 主題切換

- 頁首右側 ghost 圖示按鈕（Moon ⇄ Sun）。預設淺色。
- 切換時在 `<html>` 加／移除 `.dark`、設定 `color-scheme` 與 `<meta name="theme-color">`，存在 `localStorage["bazi-theme"]`（`src/lib/theme.ts`）。
- `index.html` 內嵌同步腳本在首次繪製前讀取設定，避免深色模式閃白。
