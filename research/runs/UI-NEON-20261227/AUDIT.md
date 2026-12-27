# PortCore UI/UX 审计报告（UI-NEON-20261227）

- 基线提交：`6d54c05a3a0a0d3b78833fe9b1d7cb274d3e9175`（分支 `feat/portcore-ui-neon`）
- 审计范围：主工作台 `src/case.html`（构建产物 `dist/Case.html`）及配套页面 `eval/score.template` → `eval/Review.html`、`rules/page.html` → `rules/PortCore-Tasks.html`
- 技术栈约束：原生 HTML/CSS/JS + Basecoat Mira + Lucide + Geist（全部本地内联，不访问外网字体、不引入新框架、不修改业务内核判定与契约）

---

## 一、现状问题诊断（基于基线代码与 1440/1024/390 实拍截图）

### 1. 主工作台 `src/case.html`（`dist/Case.html`）
1. **首屏信息优先级倒置与关键指标沉底**
   - 四个核心运营摘要卡（`#stats`：回执状态 `#state`、去重后记录、最长补传延迟、来源）被放在页面最底部（约 2000px 之下），业务员打开案件后无法一眼读取箱况汇总与延迟风险。
   - 顶栏与标题区缺少「阶段/状态速览」与「历史回放态提示」：拖回时间游标查看历史快照时，页面没有任何醒目的“历史回放模式”标识，容易误以为自己在看最新状态。
2. **按钮层级冲突与误导性主操作**
   - 页头工具栏的「从头回放」（`#play`）使用了深色主按钮样式，视觉权重压过了真正的业务动作。
   - 办理与跟踪区（`#flowCard`）中，无论当前案件是否已收齐签收凭证、是否处于接驳失约待重评状态，「签收结案核对」（`#closeBtn`）始终是唯一的实心深色主按钮；而真正紧迫的阻断解除操作（例如 BK-2451 的「失约后重评」`#reassessBtn`，或 BK-2436 04 阶段的「录入客户授权」`#authBtn` / 「复核办理条件」`#executeBtn`）反而退居白色描边次按钮，易诱发误点与阻断挫败感。
   - 禁用按钮（如 `#submitRoute:disabled`）缺少明确的视觉降权，仅改了 `cursor: default`，仍呈现深色可点击外观。
3. **办理与跟踪区文本墙密度失衡、中英混排生硬**
   - `#execGrid` 将四项许可、报价/预算、舱位状态、各分提单授权状态挤成密集分号长句，且直接暴露 `confirmed`、`schedule` 等英文枚举值，业务员扫读成本高。
   - `#blockerText` 把“可继续的并行工作”与“硬阻断原因”揉在同一段落中，视觉上无法一眼区分安全动作与必须先解除的阻塞项。
4. **导航顺序与窄屏（390px）工具缺失**
   - 侧栏把「回执筛选」排在「案件列表」之前，弱化了案件切换的主导航定位；缺乏页内分区快速跳转。
   - 窄屏（≤910px）下侧栏的「导出当前记录」（`#export`）与排序/筛选全部被 `display:none` 隐藏，手机端无法在顶部便捷导出或按异常类型筛选回执。
5. **证据核查、双时间线与表单反馈细节不足**
   - 页面存在 `#flowTimeline`（办理与回执合并时间线）与底部的 `#rows`（回执明细表），两处标题接近（`案件处理时间线` vs `案件时间线`），视觉区分弱；点击回执原文时 `#detail` 内的 `<details>原始数据</details>` 缺少折叠指示样式。
   - `#routeForm` 与 `#flowForm` 缺少动作后果说明与分态提示：校验错误与有效预览共用普通深灰文字；`input`、`select`、`textarea`、`input[type=range]` 缺少统一的 `:focus-visible` 高对比度焦点环。
   - 次级文字 `--dim: #71716d` 在 `#f6f5f3` 暖灰底上对比度约 4.3:1，略低于 WCAG AA 4.5:1 建议线。

### 2. 配套页面
- **`eval/score.template` → `eval/Review.html`**：当前使用独立的青绿/Consolas 风格（`#142d34` / `#006758` / `12px` 圆角），与主工作台 Basecoat Mira 暖灰克制体系脱节；按钮层级粗糙（依赖 `button:first-child` 选择器），表单与表格缺少清晰焦点态与状态徽章，窄屏下宽表滚动容器不够规整。
- **`rules/page.html` → `rules/PortCore-Tasks.html`**：已接近暖灰基调，但色值、圆角、卡片层次、步骤条与折叠列表视觉细节和主工作台尚未对齐；同时需严格保留 `details` 数量（6）与 `details div` 数量（31）的测试契约。

---

## 二、设计方向与具体改动计划

### 风格原则（现代海运运营工作台 · 克制高密度）
- **延续 Basecoat Mira 暖灰单色骨架**，收敛对比度与层级：背景微暖灰 `#f6f5f2`（侧栏与画布分层，卡片纯白 `#ffffff` + 细边框 `#e3e2de` + 极克制阴影），主墨色 `#181816`，次级文字提升至 `#575652`（确保在白底与暖灰底均满足 AA 对比度）。
- **语义色严格克制**：仅在真实业务语义处使用——阻断/冲突/失约用砖红 `#b43e2d`（浅底 `#fff6f4`），待核实/部分同意/暂停用琥珀 `#9a5b0c`（浅底 `#fffaf0`），已核实/正常/已结案用深海青绿 `#146c54`（浅底 `#f2faf7`）。不加营销渐变、装饰图或无意义动效。
- **信息连续工作台流**：
  1. **侧栏重构**：案件列表置顶（直观显示箱号/目的港线索与状态点），其下为页内分区导览（运输与核对 / 办理与跟踪 / 回执证据 / 回执明细）、回执异常筛选与全局工具（排序、导出）。窄屏保留紧凑案件切换栏 + 便携筛选/导出工具条。
  2. **顶栏与页头**：面包屑 + 历史回放警示条（仅在回放历史游标时出现，带“回到最新”快捷按钮）+ 搜索框（带清空/命中计数提示）。标题区强化路线、订舱号、船名/主提单、当前流转阶段徽章；「从头回放」降级为次级描边控制，不再抢夺业务主按钮焦点。
  3. **首屏紧凑运营指标带（`#stats`）**：将 4 项核心指标精简为单行高密度遥测条置顶（回执状态 `#state`、去重后记录、最长补传延迟、来源），一眼读清全局，同时不把下方核心业务挤出首屏。
  4. **运输进程（`#voyage`）+ 箱况确认（`.confirmCard`）联动**：升级节点连线、状态语义徽章与键盘焦点；冲突双原文卡片增加来源/接收时刻标签与“点击定位原文”提示；`#routeForm` 增加步骤序号徽章、分态结果反馈条（错误红/待核琥珀/分流绿）与明确的禁用按钮外观。
  5. **办理与跟踪（`#flowCard`）全面结构化**：
     - 阶段推进条（`#phaseLine`）改为清晰的状态胶囊带。
     - **责任人与阻断卡**：突出显示「下一责任人」（`#ownerText`）与「可继续与阻断」（`#blockerText`），用左色条与语义图标区分正常/待重审/阻断/已结案。
     - **05 阶段里程碑（`#miles`）**：卡片化呈现接驳/到港/可提货/送达四节点，强化状态标签、计划/实际双时间与责任方。
     - **H13–H20 结构化信息格（`#execGrid`）**：把分号长文本整理为许可徽章矩阵、报价/预算比对条、逐票授权状态行（保留 `H13–H14`/`H15–H16`/`H17–H18`/`H19–H20` 及中文状态可读性，并将 `confirmed`/`schedule` 等映射为清晰中文）。
     - **动态主次操作栏（`.flowActions`）**：根据当前真实状态动态高亮最紧迫的业务动作（如待重评突出 `#reassessBtn`，缺授权突出 `#authBtn`，待复核突出 `#executeBtn`，已允许突出 `#receiptBtn`，满足结案前提才突出 `#closeBtn`），次要/暂停动作视觉退后；所有按钮在合法状态下仍保持可点击以便验证拦截。
     - **表单渐进展开与后果说明（`#flowForm`）**：展开时显示该动作的具体业务后果与前置要求提示，错误提示升级为内联告警横幅。
  6. **证据核查（`.middle`）与回执明细表（`#rows`）**：明确区分「办理与回执合并时间线」（`#flowTimeline`）与「回执原文明细表」（`#rows`）；升级点阵延迟图视觉清晰度、回执原文卡片排版与可折叠 JSON 样式；为所有交互控件补齐高对比度 `:focus-visible` 焦点环与空/错/禁用态。

### 配套页面整理范围与理由
- **`eval/score.template` → `eval/Review.html`**：全面统一至港序暖灰运营风格（与主工作台一致的字体栈、色彩变量、卡片边框、表格密度、按钮层级、状态色彩与响应式表格滚动容器），不改动任何 DOM ID、脚本计算逻辑、题目数据与 JSON 导入导出结构。通过 `node eval/render.mjs` 重新生成。
- **`rules/page.html` → `rules/PortCore-Tasks.html`**：作为独立分发给业务同学的单文件任务页，保持轻量化与现有信息结构，做视觉统一整理（对齐主工作台色值、边框、字体数字等宽、步骤编号卡、清晰主次按钮与折叠项排版、完善焦点环与窄屏适配）。严格不增减 `<details>` 及 `details div` 节点，通过 `node rules/render.mjs` 重新生成并确保 `python3 test/policy.py` 字节级校验通过。

---

## 三、保留契约清单（严禁破坏）

1. **核心业务与规则零改动**：不修改 `src/events.ts`、`src/confirmation.ts`、`src/core.ts`、`src/flow.ts`、`src/policy.ts` 的业务判定、校验、回放或时间语义。
2. **主页面元素 ID 与选择器契约**：完整保留 `#list`、`#filters`、`#sort`、`#export`、`#find`、`#heading`、`#meta`、`#date`、`#clock`、`#play`、`#voyage`、`#voyageBox`、`#legs`、`.confirmCard`（`data-alert`）、`#decisionTitle`、`#decisionHint`、`#editRoute`、`#compare`、`#nextWork`、`#action`、`#routeForm`、`#choices`、`#check0..2`、`#reason`、`#routeResult`、`#cancelRoute`、`#submitRoute`、`#history`、`#notes`、`#flowCard`、`#flowTitle`、`#flowState`、`#phaseLine`、`#ownerText`、`#blockerText`、`#miles`、`.mile`、`#execGrid`、`#authBtn`、`#executeBtn`、`#receiptBtn`、`#evidenceBtn`、`#pauseBtn`、`#resumeBtn`、`#reassessBtn`、`#closeBtn`、`#flowForm`、`#flowFormTitle`、`#kindRow`、`#flowKind`、`#occurRow`、`#flowOccur`、`#billRow`、`#flowBill`、`#flowNote`、`#flowCheck`、`#flowCheckText`、`#flowError`、`#flowCancel`、`#flowSubmit`、`#flowTimeline`（`button.dataset.id` 且首个 class 名为事件类型）、`#total`、`#unit`、`#plot`、`.series`、`#prev`、`#range`、`#count`、`#next`、`#ref`、`#detail`、`.evidence`、`#order`、`#rows`、`#stats`、`#state`。
3. **关键文本与导出结构契约**：
   - `#state` 精确匹配 `已装船` / `待提箱` / `已提箱` / `已进场` / `回执待核查` / `接驳失约`。
   - `#ownerText` 结案时精确匹配 `已结案`；`#blockerText`、`#flowState`、`#phaseLine`、`#execGrid`、`.mile`、`#flowError`、`#decisionTitle`、`#action` 保持全部测试断言关键字。
   - JSON 导出保持 `version: 'S01-R04'`、`flowVersion: 'T005-R01'`、`visit`、`observations`、`receipts`、`manual`、`flow` 原结构。
   - `test/screen.mjs` 精简模拟 DOM 兼容（不依赖未 stub 的 `window`、`classList`、`setAttribute` 等）。
   - `src/policy-view.js` 注入兼容（保持 `$('reason').before(panel)` 可正常挂载与交互）。
4. **配套页契约**：
   - `rules/PortCore-Tasks.html` 与 `node rules/render.mjs` 产物完全一致，保留 6 个 `<details>`、31 个 `details div` 及 `#file` 导出与 `rules/PortCore-Rulebook.md` 一致。
   - `eval/Review.html` 与 `node eval/render.mjs` 产物完全一致，保留所有计分 ID 与 JSON 导出/恢复格式。
