# PortCore R6 / R7 泳道图正式迁移与视觉修复实施说明

基线提交：`951a676011c1f71c3fe978f3e31bf1c26000574b`（R6 泳道图迁移基线，分支 `feat/portcore-swimlane`；前序 R5 基线 `6e5554e0a9514d1fa2d55b595064e71ea4f72f06`）
产出截图：`bk2418-desktop.png`、`bk2418-mobile.png`、`bk2436-desktop.png`、`bk2436-mobile.png`、`bk2451-desktop.png`、`bk2451-mobile.png`

---

## 一、实际架构与数据接线（零硬编码假图）

本轮严格遵循「不改业务内核、不在图组件里另造状态机、所有数据由真实 `fixtures/cases.json` + `fixtures/flow-seeds.json` + `controller.ts` + 只读内核投影驱动」：

1. **纯投影数据模型 `src/app/swimlane-model.ts`**：
   - 输入仅读取 `CaseController` 当前态（`c`、`pos`、`x`、`rows()`、`decisionView()`、`flowView()`、`note()`、`policyKeys()`）。
   - **动态列构建**：按截至游标 `ctl.rows()` 的真实回执生成时序刻度；相邻回执间隔 ≥ 1.5 天时自动插入锯齿省略列（如 BK-2451 的 `3天省略`）；`CONNECT_PLAN` 带 `dueAt` 时自动展开跨列计划窗（`10:00 → 13:00 截止`）；右侧挂载人工关口列。回拨时间游标时未来回执、异常断点、计划窗均同步消失，零未来泄露。
   - **四泳道归类**：`物理确认轨`（确认实绩主线 + 异常断点）、`船公司`、`码头 / 堆场`、`车队 / 人工`（提箱/订舱/签收 + 人工关口节点）。
   - **全类型节点**：实绩圆点、同号冲突菱形 A/B + 对撞弧与 `anomaly-conflict` 断点、书面核实方框、迟到补传向左归位弧（声呐青 `#266D7A`）、重复回执幂等去重弧、斜纹计划接驳窗（`actual=false`）、超期未回虚线框、失约断壁与 `anomaly-missed` 断点、右侧 `human-gate` 人工关口节点（随真实 `manual` / `bills` / `review` / `receipt` / `paused` / `reassessmentRequired` / `closed` 实时演化）。
   - **因果规则双向联动**：根据实时冲突、书面回复、迟到归位、重复合并、计划窗、失约重评、逐票授权与四项许可动态生成规则条目，与泳道节点双向绑定。

2. **交互式泳道组件 `src/app/SwimlaneChart.tsx`**：
   - 复用 React 19 + Tailwind 4 + Shadcn(new-york) + Radix + Lucide，无新增第三方依赖、无 CDN。
   - 桌面与移动端均保留左侧 `sticky` 泳道列 + 可横向滚动时序画布（移动端按案例焦点自动居中首帧，整页横向零溢出）。
   - **非纯颜色选中态**：深港蓝 `#183652` 四角准星框（`⌜ ⌝ ⌞ ⌟`）+ 深色胶囊标签 + 底部垂直指向锚点 + `aria-pressed`，支持鼠标点击、触屏点击、`Tab`、`Enter`/`Space`、`←`/`→` 切换与 `Esc` 收起。
   - **就地详情条 `#nodeInspector`**：默认收起；点击任意节点后在图底缘就地展开三栏内容（事实与原文/冲突双栏对比、关联规则芯片、下一步影响与快捷业务入口），并与下方收敛规则栏双向聚光联动。

3. **统一工作台壳层 `src/app/App.tsx`、`src/app/ProcessPage.tsx`、`src/index.css`**：
   - 取消 R5 左侧宽边栏、4 格 KPI 指标条与 5 步垂直列表，改为顶部统一命令与切案栏 + 全宽裁决主操作带 + 泳道核心主舞台 + 默认收敛的规则/关口/费用抽屉 + 低权重元数据页脚。
   - **视觉系统与统一主操作（R7 修复）**：完整落实日间盐雾白 `#F7F6F2`、船舱白 `#FFFFFF`、暖砂灰 `#EFECE6`、缆绳灰 `#E2DFD7`、深渊墨 `#141A21`、港口灰 `#545E69`、深港蓝 `#183652`、声呐青 `#266D7A`/`#E9F3F5` 及 5 组状态色与深色模式 token；严格遵循 70/20/8/2 比例，零紫粉渐变。无论 `READY`、`STOP` 或 `CHECK`，当前办理区唯一主按钮（`#authBtn` / `#executeBtn` / `#receiptBtn` / `#evidenceBtn` / `#closeBtn` / `#reassessBtn` / `#resumeBtn` 以及唯一主操作态的 `#editRoute`）一律统一为深港蓝实底 `#183652` + 白字 `#FFFFFF`（暗色模式 `#6AA2CE` + `#0E1318`），不再用状态色铺满整颗主按钮；次级「核对箱况」按钮保留白底轮廓样式；异常与待办继续通过按钮旁的 `STOP`/`CHECK` 状态徽章、几何形状与布局边框明确传达。
   - **三档字体与最小 14px 约束（R7 修复）**：取消全部 `text-[13px]`、`fontSize={13}` 及 13px 徽章/芯片/刻度/明细样式；统一为大标题与关键目的地（19–22px）、常规业务正文与操作（14–16px）、必要等宽数据（14px）。同步微调泳道图 1024px 紧凑桌面列宽与计划窗边距（无撞线、无裁切、1024px 7 列完整可见）。真实 Chromium 在 1440×900、1024×768、390×844 下遍查处理/证据/记录三页及展开抽屉与弹窗，可见业务文字 `<14px` 数量为 **0**。
   - **业务写入零旁路**：箱况签认仍经 `#routeForm` → `reviewRoute` / `decide(A5)` / `confirmRoute`；授权、复核、回执、补证、暂停/恢复、失约重评、结案仍经 `FlowDialog` → `controller.submitFlow()` → 只读内核。

---

## 二、保留的旧契约与测试更新说明

1. **内核零修改**：`src/events.ts`、`src/confirmation.ts`、`src/core.ts`、`src/flow.ts`、`src/policy.ts` 均未改动一行。
2. **保留的 DOM 契约与导出结构**：
   - `#list` / `#list button` / `#list .active`、`#heading`、`#headBadge`、`#flowState`、`#state`、`#decisionTitle`、`#ownerText`、`#action`、`#compare`、`#phaseLine`、`#blockerBox`、`#blockerText`、`#miles` / `.mile`、`#execDetails` / `#execGrid`；
   - `#editRoute`、`#routeForm`、`#check0`–`#check2`、`[data-fact]`、`#reason`、`#routeResult`、`#submitRoute`、`#cancelRoute`；
   - `#authBtn`、`#executeBtn`、`#receiptBtn`、`#evidenceBtn`、`#pauseBtn`、`#resumeBtn`、`#reassessBtn`、`#closeBtn`、`#moreActions`、`#flowForm` 全字段；
   - `#range`、`#prev`、`#next`、`#count`（在主泳道页与证据页均按同一 `controller.pos` 可用，且 Radix Tabs 卸载非活动面板无重复 ID）、`#play`、`#date`、`#clock`、`#replayPill`、`#backLatest`、`#export`、`#mobileExport`；
   - 证据页与记录页全部原有 ID 与交互，以及 `S01-R04` / `T005-R01` JSON 导出结构。
3. **测试更新**：
   - R6：将 `test/view.py` 原 `#legs button` 计数 5 断言替换为等价更强的泳道交互断言（校验 `#swimlaneCanvas .sw-node` ≥ 7、`anomaly-conflict` 与 `human-gate` 节点存在、点击异常节点展开 `#nodeInspector` 且含 `RC-2436-03`、`Esc` 正确收起，同时保留 `#compare button == 2` 及全部原有业务断言）。
   - R7：在 `test/view.py` 中补充三案唯一主操作统一深港蓝实底（`rgb(24, 54, 82)` / `rgb(255, 255, 255)`）与三视口可见业务文字 `>= 14px` 回归断言；`test/browser-flow.py`、`test/policy.py`、`test/screen.mjs` 及全部 136 个单元测试均未改动直接通过。

---

## 三、自动化验证与三态构建结果（R7 实测）

- `npm run typecheck`：通过（0 errors）
- `npm test`：**136 / 136** 通过
- `npm run build`：通过（输出 `dist/Case.html`）
- `node test/screen.mjs`：通过（DOM-independent controller 全流程）
- `python3 test/policy.py`：通过（31 tables、124 simulated tests、incomplete / invalid ZIP / digest / A5 与基线一致）
- `python3 test/view.py`：通过（1440 / 1024 / 390 三视口全流程、泳道节点、深港蓝主 CTA 与 `>=14px` 断言）
- `python3 test/browser-flow.py`：通过（**59 assertions / 27 snapshots**，0 pageerror / 0 console error）
- **三态确定性构建 SHA-256 一致性**（`@import "tailwindcss" source(".");` 严格限定扫描 `src/`，不含 `dist/` 与 `design/`）：
  - clean-first：`d915d099b39843e87320525277c1a222bdd14c2d9f9df5ff32e0d545440018ad`
  - retained rebuild：`d915d099b39843e87320525277c1a222bdd14c2d9f9df5ff32e0d545440018ad`
  - clean-copy / git-archive rebuild：`d915d099b39843e87320525277c1a222bdd14c2d9f9df5ff32e0d545440018ad`
- **真实 Chromium 三视口实测（1440×900、1024×768、390×844）**：
  - 0 pageerror、0 console error、0 横向溢出（所有案例、三页及交互展开态 `scrollWidth <= innerWidth`）、0 处 SVG 文字重叠或裁切；
  - 全部处理/证据/记录三页及展开面板/表单中可见业务文字 `<14px` 数量为 **0**；
  - 三案唯一主操作在日间模式均为 `rgb(24, 54, 82)` (`#183652`) + `rgb(255, 255, 255)`，切至 `.dark` 暗色模式均为 `rgb(106, 162, 206)` (`#6AA2CE`) + `rgb(14, 19, 24)` (`#0E1318`)；次级 `#editRoute` 保持白底轮廓样式；
  - 1440×900 / 1024×768 / 390×844 首屏同时可见目的地、状态、泳道主图、下一责任人与唯一主操作（1024×768 三案泳道 7 列完整入框无右缘裁切）。

---

## 四、未验项说明

- **深色模式整页视觉走查**：已按用户给定 token（`#0E1318` / `#161D24` / `#25303B` / `#E8ECF0` / `#6AA2CE`）写入 `src/index.css` 的 `.dark` 变量，并在 Chromium 中验证 `.dark` 下三案唯一主按钮渲染为 `#6AA2CE` + `#0E1318`；页面未额外增加深色切换按钮，也未单独抓取整页深色模式截图。
- **真实外部模型与线上服务**：按本单范围要求未接入真实模型 API、未访问真实账号或生产服务、未合并 `main` 或执行部署。
