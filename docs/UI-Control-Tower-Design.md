# PortCore UI R5：货运控制塔工作台设计说明（Control Tower Redesign）

日期：2026-12-27  
分支：`feat/portcore-shadcn-controltower`  
基线：`16c9705d4c0fb35bfcb436b20835a2293b359e40`  
证据目录：[research/runs/UI-CONTROLTOWER-20261227/](../research/runs/UI-CONTROLTOWER-20261227/README.md)

---

## 1. 调研来源与方法

本轮重组面向「现代海运货运控制塔」信息架构，基于公开产品资料与参考文档进行交互模式提炼（仅学习信息架构与操作流，不复制任何第三方品牌、文案、logo、图标或视觉素材）：

1. **内部参照整理**：`portcore-controltower-reference.md`（对 Flexport Shipment Page、project44 Ocean Visibility、GoComet Tracking View 的一手资料梳理）。
2. **Flexport Platform & Shipment Details（公开资料）**：
   - https://www.flexport.com/products/flexport-platform
   - https://www.flexport.com/videos/shipment-details
   - 核心启发：顶部单行运单身份与自然语言状态、中央垂直多式联运时间线（计划 vs 实际对照 + 航段可展开详情 + 异常直接落在节点上）、右侧常驻 Action/Task 收件箱、按任务切分二级页面、移动端任务优先。
3. **官方 Shadcn UI（new-york）组件规范**：
   - https://ui.shadcn.com/docs/components
   - 现有 13 类官方组件（Button / Card / Tabs / Badge / Table / Select / Input / Textarea / Checkbox / Alert / Separator / DropdownMenu / Dialog）继续作为全部交互原语底座，零 Basecoat 残留、零外部 CDN 资源。

---

## 2. 采用与舍弃的模式

### 采用的模式
1. **顶部整合式运单身份头（Consolidated Shipment Header）**
   - 合并原双层顶栏（去掉冗余的「海运工作台 / 案件详情」独立面包屑条），在单一顶部区域直接呈现：起运→目的港与运单号 `#heading`、自然语言流程状态 `#headBadge`、历史回放提示 `#replayPill`、海运整箱/船名航次/提单号/箱号/中转港/目标交付日期 `#meta`，右侧聚合时间游标 `#date`（含 `#clock`）、回放开关 `#play` 与导出 `#export`/`#mobileExport`。
   - 为桌面 1024×940 与移动 390×844 均省出 40–75px 首屏高度。
2. **中央垂直运输时间线作为主舞台（Vertical Shipment Timeline）**
   - 将原横向 5 点步进条重构为**垂直货运时间线**（`#voyage` / `#legs`）：每段展示状态节点、航段名、港口/堆场/船舶上下文、关键回执摘要、时间与来源；点击航段直达回执原文；并利用原生 `<details><summary>` 提供「航段与回执详情」渐进展开（来源、回执号、发生/接收时间、船名航次、补传延迟），在不增加 `<button>` 数量的前提下实现按需展开。
   - 在 `05` 已装船及中转阶段，将原挤在右侧卡片中的 4 个在途/交付节点（`#miles`：接驳、到港、可提货、送达）**并入中央时间线底部**作为「中转与目的港交付节点」，以左侧状态色条与「计划 vs 实际」对照延续完整货运旅程。
3. **异常与人工核查直接锚定在时间线下方**
   - 冲突对比（`#compare`）、人工分流表单（`#routeForm`）与下一步建议（`#nextWork`）紧贴垂直时间线底部，且异常节点在时间线上直接以红色状态块与冲突摘要高亮，形成「异常节点 → 冲突对比原文 → 人工分流」的连贯视线。
4. **右侧常驻办理与待办区（Sticky Action & Task Inbox）**
   - `#flowCard` 桌面端采用 `lg:sticky lg:top-[132px]` 常驻右侧，聚焦四个高信号区块：**下一责任人**（`#ownerBox`）、**可继续与阻断**（`#blockerBox`）、**唯一核心主操作 + 更多操作菜单**（`#moreActions`）、**3×2 办理进度关口**（`#phaseLine`，避免原 6 列过窄导致 `05 已装船...` 截断）。
   - 将低频但必查的 H13–H20 规则、费用报价、许可与分提单授权明细收纳进底部折叠区「费用、授权与办理依据」（`#execDetails`），摘要行直接露出授权计数与许可/状态概览。
5. **移动端任务优先重组（390×844）**
   - 移动端顶部改为纵向分层（运单标题与状态行 → 船名提单行 → 回放与导出工具行 → 页签），避免 flex 挤压换行。
   - 主区通过 `order-1 / order-2` 优先呈现「当前办理与待办」（状态、下一责任人、阻断、唯一主按钮），再自然向下进入垂直运输时间线与核查区；全部 3 个样本案的主按钮均落在 `y <= 660px`（首屏 `844px` 内）。

### 舍弃的模式
1. **舍弃全球地图与实时 AIS 轨迹插件**：PortCore 定位是离线单文件、零外部运行时资源的事实回执核验工作台，引入外部地图瓦片违背离线与零外链约束。
2. **舍弃复杂多角色评论区/协作者体系**：用户明确单管理员模式（「海运客服 · 单岗办理」），不引入无业务后端支撑的社交/审批协作噪声。
3. **舍弃营销式大留白与重复装饰标签**：去除冗余副标题与大块 KPI 卡片，将 `#stats` 收敛为紧凑单行（移动端 2×2）遥测条。

---

## 3. 视觉与交互工程决策

- **色彩系统**：中性冷灰画布（`#f4f6f8`）+ 纯白工作面（`#ffffff`）+ 单一克制深海蓝主强调色（`#173a5e`）；仅在真实状态处使用低饱和语义色（正常 `#0f6a4b`、提示/暂停 `#9a5b0c`、冲突/失约/阻断 `#b42318`）。
- **排版与字号下限**：自托管 Geist Variable + 系统中文无衬线，`tabular-nums` 等宽数字对齐；全站所有可见业务文字经 Playwright DOM 审计严格 `>= 12px`（`below12: []`）。
- **每状态严格唯一主操作**：
  - 当 `#flowCard` 存在流程主按钮（`#authBtn` / `#executeBtn` / `#receiptBtn` / `#evidenceBtn` / `#resumeBtn` / `#reassessBtn` / `#closeBtn`）时，`#editRoute` 自动退为 `outline` 次按钮；
  - 当无流程主按钮且未结案（如 `BK-2436` 冲突核查或签认需重审）时，桌面端（`>=1024px`）仅 `#editRoute` 为实色主按钮（`#flowRouteBtn` 隐藏），移动端（`<1024px`）仅首屏 `#flowRouteBtn` 为实色主按钮而 `#editRoute` 保持 `outline`。
- **动效与弹窗稳定性**：
  - 全局加入 `@media (prefers-reduced-motion: reduce)` 支持；
  - 移除 `DialogOverlay` / `DialogContent` 的延迟退出动画并加上 `data-[state=closed]:pointer-events-none`，解决连续快速提交弹窗时退出遮罩截获下一次点击（`BK-2418` 授权后连续补证）的竞态问题，并确保 `Escape` 即时关闭弹窗。
- **构建确定性**：保持 `src/index.css` 首行 `@import "tailwindcss" source(".");`（R4 修复），空 `dist` 首建、保留产物再建与完整工作树再建的 `dist/Case.html` SHA-256 逐字节一致。

---

## 4. 自动化与 DOM 契约兼容性映射

| 既有契约 / 元素 ID | R5 中的位置与角色 | 兼容性保障 |
|---|---|---|
| `#list` / `.case-nav.active` | 左侧运单导航（移动端顶部横向切换） | 完整保留按钮顺序与 `.active` 标记 |
| `#heading` / `#headBadge` / `#meta` / `#replayPill` / `#backLatest` | 顶部整合式运单头 | 保留文本结构与历史回放切换 |
| `#date` / `#clock` / `#play` / `#export` / `#mobileExport` | 顶部右侧控制工具栏 | 桌面/移动导出与回放交互零改动 |
| `#tab-process` / `#tab-evidence` / `#tab-records` | 顶部页签栏（增加非侵入计数） | 保持三页完整可用与既有点击路径 |
| `#stats` / `#state` | 顶部紧凑控制塔状态条 | 保持 `#state` 实时箱况文本与 `aria-live` |
| `#voyage` / `#voyageBox` / `#legs` | 左侧主区垂直运输时间线 | `#legs button` 严格保持 5 个；航段详情使用 `<details><summary>`；1024×940 完整在首屏内（`bottom <= 655px`） |
| `#miles` / `.mile` | 05 阶段并入主时间线底部「中转与目的港交付节点」 | 保留 4 个 `.mile` 节点与「计划 / 实际 / 责任」语义 |
| `#decisionTitle` / `#decisionHint` / `#compare` / `#nextWork` / `#action` / `#editRoute` | 紧贴主时间线底部的异常与分流核查卡 | 保留 `#compare button` 成对冲突对比与原文跳转 |
| `#routeForm` / `#choices` / `#check0..2` / `[data-fact]` / `#reason` / `#routeResult` / `#submitRoute` / `#cancelRoute` | 分流核查卡内嵌表单 | 全字段与 A5 策略注入选择器不变 |
| `#flowCard` / `#flowState` / `#ownerBox` / `#ownerText` / `#blockerBox` / `#blockerText` | 右侧常驻「当前办理与待办」区 | 1440×940 / 1024×940 / 390×844 首屏全部可见 |
| `#authBtn` `#executeBtn` `#receiptBtn` `#evidenceBtn` `#pauseBtn` `#resumeBtn` `#reassessBtn` `#closeBtn` `#moreActions` `#flowRouteBtn` | 右侧待办操作区（唯一主操作 + 更多操作菜单） | 全 ID、点击与键盘交互路径不变 |
| `#phaseLine` / `#execDetails` / `#execGrid` | 右侧待办区下部（3×2 关口格 + 费用授权折叠区） | 保留 H13–H20 结构文本与展开可读性 |
| 后端内核 5 文件 | `src/events.ts` `src/confirmation.ts` `src/core.ts` `src/flow.ts` `src/policy.ts` | **零改动**（`git diff` 为空） |
