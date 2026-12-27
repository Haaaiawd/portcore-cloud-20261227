# PortCore UI ↔ 后端业务内核对照表（UI-Backend-Map）

本文档核对 `src/app/`（React + Shadcn UI 货运控制塔工作台与 `createCaseController` 控制器）与只读业务内核（`src/events.ts`、`src/confirmation.ts`、`src/core.ts`、`src/flow.ts`、`src/policy.ts`）之间 8 条核心业务路径的接线、前置条件、状态变化、成功/阻断反馈及对应测试。

> **内核不变性核查结论**：本轮泳道图核心工作台迁移（R6）未改动 `src/events.ts`、`src/confirmation.ts`、`src/core.ts`、`src/flow.ts`、`src/policy.ts` 任何一行代码；UI 通过 `src/app/controller.ts`、`src/app/swimlane-model.ts` 纯投影函数与 `src/types/kernel/{core,flow}.d.ts` 类型边界调用既有内核。核对过程中未发现需要绕过或修改内核逻辑的阻塞缺陷；既有边界约束（例如时间游标、多票授权一致、签认失效重审、确认失约重评、结案前置条件）均在 UI 端真实暴露且未隐藏阻断。
>
> **R6 / R7 界面结构与视觉规范**：以多方时序泳道图（`#swimlane` / `#swimlaneCanvas` + 就地详情条 `#nodeInspector` + 集成游标 `#prev/#range/#next/#count`）取代 R5 的左侧边栏、4 格 KPI 指标条与 5 步垂直列表；案件目的地、状态、下一责任人与唯一主操作统一置于泳道图上方裁决带；`05` 阶段在途与交付节点（`#miles`）紧接泳道图底部延续展示；办理关口条（`#phaseLine`）、规则依据与原文（`#causalDock`）及费用/授权依据（`#execDetails`）统一收敛于图下方并默认折叠详情。R7 进一步将全部 `READY`/`STOP`/`CHECK` 状态下的唯一主操作按钮（含唯一主操作态 `#editRoute`）统一为深港蓝实底 `#183652`（暗色模式 `#6AA2CE` + `#0E1318`），次级「核对箱况」保留轮廓样式，并将处理/证据/记录三页可见业务文字统一下限为 `14px`。所有业务入口 ID、表单字段与导出结构保持完全兼容。

---

## 1. 箱况确认 / 分流（`reviewRoute` / `confirmRoute`）

- **UI 入口**
  - 处理页左侧主舞台垂直时间线（`#voyage`）下方锚定的「箱况待确认 / 装船记录冲突」核查卡片右上角按钮 `#editRoute`（「核对箱况」；当流程无其他主操作且处于桌面 `>=1024px` 时呈现为唯一实色主按钮，否则为次级轮廓按钮）；
  - `< 1024px` 视口（如 390px 移动端）当流程处于待核实或签认需重审态时，首屏「当前办理与待办」区（`#flowCard`）内提供唯一实色主按钮 `#flowRouteBtn`（「核对箱况」），点击后展开 `#routeForm` 并平滑定位；
  - 表单内包含三问逐级选择 `#check0` / `#check1` / `#check2`（无障碍标签绑定 `H01`–`H03`）、可选 A5 追加事实 `[data-fact="..."]`、依据输入框 `#reason` 与提交按钮 `#submitRoute`。
- **前置条件**
  - 实时预审调用 `previewRoute()` -> `reviewRoute(x.stage, answers, reason)`，若注入策略包（A5）则再经 `decide(policyRule, facts)` 复核；
  - 改判、冲突核实或结果为 `VERIFY` 时必须填写 `#reason`（`reviewRoute` 否则返回 `error` 并禁用 `#submitRoute`）；
  - 正式确认 `02`/`03`/`04`/`05` 时，`controller.ts` 按答案收集 `manualEvidenceKeyForAnswer(x.records, ...)` 绑定责任方回执，由 `confirmRoute` 调用 `validateManualEvidence` 校验证据真实性、时间不晚于确认时刻及来源责任匹配。
- **调用函数**
  - 预览：`src/app/controller.ts::previewRoute()` -> `src/confirmation.ts::reviewRoute()` + `src/policy.ts::decide()`
  - 提交：`src/app/controller.ts::submitRoute()` -> `src/core.ts::manualEvidenceKeyForAnswer()` -> `src/flow.ts::confirmRoute()`
- **状态变化**
  - 成功时向 `flow.actions` 追加 `type: 'manual-route'` 动作，并向 `journal` 追加人工签认记录、`observations` 追加 `submit` 观测；
  - `projectFlow()` 重新计算 `stage`（如 `VERIFY` -> `04`）、`manual`、`manualStatus`（如重签后清除 `reviewRequired`）、`nextOwner` 与 `blockers`；
  - 原始冲突回执保留在 `receipts` 与 `timeline` 中，不被删除或覆盖；
  - 后续若收到改变箱况/分流的新证据，`reviewManualCurrency` 将该签认标为 `stale: true`、`reviewRequired: true`，回拨时间游标到旧时刻则保持 `current: true`。
- **成功可见结果**
  - `#routeForm` 收起；`#decisionTitle` 更新为 `已确认 · 04 已进场未装船`（或 `业务员已登记待核实`），`#compare` 冲突对比卡收敛（若非 `VERIFY`）；
  - `#flowState`、`#headBadge`、`#phaseLine`（「客服确认」格）、`#ownerText` 同步切换；
  - 「记录」页 `#history` 与 `#flowTimeline` 新增 `客服确认` 记录，JSON 导出 `manual[]` 与 `flow.manual` 同步。
- **阻断可见结果**
  - 缺理由或 A5 策略为 `STOP`/`CHECK`：`#routeResult` 标红/标黄提示，`#submitRoute` 保持禁用；
  - 缺少有效责任方证据：`confirmRoute` 返回 `BAD_INPUT: 人工分流证据无效（...）`，`#routeResult` 红色高亮展示原因，`#routeForm` 保持打开不落盘。
- **对应测试**
  - 单元测试：`test/confirmation.test.mjs`、`test/core.test.mjs`、`test/flow.test.mjs`（含 `confirmRoute rejects invalid evidence`、`stale manual signoff`、`all four legal manual paths`）
  - 控制器与浏览器：`test/screen.mjs`、`test/view.py`（含 `BK-2418` 缺证据拦停与 `BK-2436` 冲突确认）、`test/policy.py`（A5 策略阻断与放行）、`test/browser-flow.py`（直接进 04、签认失效重审与重签恢复）

---

## 2. 客户授权（`recordAuthorization`）

- **UI 入口**
  - 处理页右侧常驻「当前办理与待办」区（`#flowCard`）：在 `04` 或 `05` 阶段且仍有未完成完整授权的受影响分提单时，主按钮 `#authBtn`（「录入客户授权」）；否则收纳在 `#moreActions`（「更多操作」）下拉菜单中；
  - 点击打开 Shadcn `Dialog`（`#flowForm`），包含分提单选择 `#flowBill`（仅列 `bill.affected === true`）、人工说明 `#flowNote`、核对勾选 `#flowCheck` 与提交 `#flowSubmit`。
- **前置条件**
  - 案件未结案（`!p.closed`）且阶段为 `04` 或 `05`；
  - 必须勾选 `#flowCheck` 且 `#flowNote` 去空白后不少于 6 字；
  - `billId` 必须属于当前案件 `flow.bills`。
- **调用函数**
  - `src/app/controller.ts::submitFlow()` (`flowMode === 'auth'`) -> `src/flow.ts::recordAuthorization(flow, { id, billId, at, actor, authorization })`
- **状态变化**
  - 向 `flow.actions` 追加 `type: 'manual-authorization'` 记录，按当前 `proposal` 的 `version`、`operation`、`scope`、`amount`、`currency`、`payer`、`deliveryDate` 写入 `status: 'full'`、`agreed: ['schedule','cost','scope']` 与原文依据；
  - `projectFlow()` 中对应分提单 `bills[].authorization` 更新；`observations` 记录 `authorize`。
- **成功可见结果**
  - 弹窗关闭；`#phaseLine` 中「客户授权」计数更新（如 `0/2` -> `1/2` -> `2/2` 且变绿）；
  - 展开 `#execDetails` 后，`H15–H16` / `H19–H20` 提单列表对应行变为绿色「完整授权」；
  - 在 `04` 阶段全票授权完成后，主操作自动推进为 `#executeBtn`（「复核办理条件」）；
  - 「记录」页时间线新增「客户授权」条目，点击可见 `#manualDetail`。
- **阻断可见结果**
  - 未勾选核对声明或说明不足 6 字：弹窗不关闭，Shadcn `Alert`（`#flowError`）提示缺项；
  - 若分提单不在本案范围内：内核抛 `BAD_INPUT: authorization billId`，由 `#flowError` 捕获展示。
- **对应测试**
  - 单元测试：`test/execution.test.mjs`、`test/flow.test.mjs`
  - 浏览器：`test/browser-flow.py`（`BK-2436` 两票逐票授权 `HBL-2436` / `HBL-2436B` 推进至 `客户授权 2/2`；`BK-2418` 录入 `HBL-2418` 费用授权以解锁结案）

---

## 3. 办理条件复核（`reviewExecutionForFlow`）

- **UI 入口**
  - 处理页「办理与跟踪」卡片：在 `04` 阶段且全部受影响分提单已完整授权、尚无通过复核时为主按钮 `#executeBtn`（「复核办理条件」）；授权未齐时位于 `#moreActions` 下拉菜单中，仍允许业务员主动触发校验以查看缺口；
  - 打开 `#flowForm` 弹窗，勾选逐票核对声明 `#flowCheck` 并填写 `#flowNote` 后提交。
- **前置条件**
  - 案件未结案且 `p.stage === '04'`；
  - 表单校验通过（勾选声明 + 不少于 6 字说明）；
  - 业务放行前提由内核 `reviewExecution(snapshot, request)` 统一判定：有效且未失效的人工分流签认、当前方案版本与范围匹配、报价在预算内且币种完整、舱位确认未过期、四项许可（申报/查验/放行/场站许可）全部核实、全部受影响分提单均具完整当前版本授权、无重复/冲突幂等键与未来时间。
- **调用函数**
  - `src/app/controller.ts::submitFlow()` (`flowMode === 'execute'`) -> `src/flow.ts::reviewExecutionForFlow(flow, request)` -> `src/core.ts::reviewExecution(snapshot, request)`
- **状态变化**
  - 无论允许或阻断，均向 `flow.actions` 追加 `type: 'execution-review'` 留痕记录（含完整 `request` 与 `decision`）；
  - 保留同游标真实追加顺序（`actionOrder`）。
- **成功可见结果**
  - `decision.allowed === true` 时弹窗关闭；
  - `#phaseLine`「执行复核」变为绿色「允许」，主按钮自动切换为深港蓝实底 `#receiptBtn`（「登记办理回执」）；
  - `#execDetails` 展开可见 `复核：允许办理`；「记录」页时间线新增「执行复核」记录。
- **阻断可见结果**
  - `decision.allowed === false` 时弹窗保持打开，`#flowError` 展示 `复核阻断：...`（列出内核返回的 `reasons` 与 `missingEvidence`）；
  - 同时 `#phaseLine` 变为红色「阻断」，`#blockerBox` 聚合展示复核阻断原因，且「记录」页时间线保留本次阻断留痕（点击后标记 `阻断留痕`）。
- **对应测试**
  - 单元测试：`test/execution.test.mjs`（同箱两票单边同意、许可缺失、预算/报价/舱位/版本/幂等/未来时间全覆盖）、`test/flow.test.mjs`
  - 浏览器：`test/browser-flow.py`（`BK-2436` 授权未齐前触发复核被明确阻断并留痕；两票全授权后复核通过并出现 `#receiptBtn`）

---

## 4. 实际办理回执（`recordExecutionReceipt`）

- **UI 入口**
  - 处理页「办理与跟踪」卡片：当 `04` 阶段已有 `allowed === true` 的实施复核且尚未登记办理回执时，为主按钮 `#receiptBtn`（「登记办理回执」，深港蓝实底）；
  - 打开 `#flowForm` 弹窗录入核对依据与声明后提交。
- **前置条件**
  - 案件未结案；存在已通过的 `execution-review` 且未登记过 `execution-receipt`；
  - 内核 `recordExecutionReceipt` 会再次以当前快照重跑 `reviewExecution`，确保从复核到登记期间未因新回执造成签认失效或条件变更，并经 `recordExecution` 校验幂等键与操作号不重复。
- **调用函数**
  - `src/app/controller.ts::submitFlow()` (`flowMode === 'receipt'`) -> `src/flow.ts::recordExecutionReceipt(flow, { id, request, receipt, note })` -> `src/core.ts::reviewExecution()` & `recordExecution()`
- **状态变化**
  - 向 `flow.actions` 追加 `type: 'execution-receipt'` 记录，写入 `operationId`（如 `OP-2436-01`）、`requestKey`、`planVersion` 及绑定的 `request` payload；
  - `projectFlow()` 中 `executions` 增加对应实际回执。
- **成功可见结果**
  - 弹窗关闭；`#phaseLine`「办理回执」变为绿色「已登记」；
  - `#receiptBtn` 隐藏，主操作推进为 `#evidenceBtn`（「补证 / 登记回执」）；
  - `#execDetails` 中显示 `回执：OP-2436-01`；「记录」页时间线按真实追加顺序展示「办理回执」并同步导出 JSON。
- **阻断可见结果**
  - 无已通过复核、或复核因新证据失效、或操作号/幂等键冲突时，内核抛错并由 `#flowError` 展示原因，弹窗不关闭且不写入。
- **对应测试**
  - 单元测试：`test/execution.test.mjs`、`test/flow.test.mjs`（含 `stale manual signoff blocks execution receipt`）
  - 浏览器：`test/browser-flow.py`（`BK-2436` 复核放行后登记办理回执，验证 `办理回执 已登记` 与同游标追加顺序及 JSON 导出一致）

---

## 5. 补证 / 业务回执（`addSimulatedReceipt` / `appendReceipt`）

- **UI 入口**
  - 处理页「办理与跟踪」卡片：在 `04` 已登记办理回执或 `05` 已完成授权未达结案条件时为主按钮 `#evidenceBtn`（「补证 / 登记回执」）；其余未结案状态收于 `#moreActions` 菜单中；
  - 打开 `#flowForm` 弹窗，展示回执类型 `#flowKind`（`04` 阶段提供 `LOADED`；其他阶段提供 `CONNECT_PLAN`、`CONNECT`、`MISSED`、`ARRIVED`、`AVAILABLE`、`DELIVERED`、`SIGN`）、发生/计划截止时间 `#flowOccur`、`#flowNote` 与 `#flowCheck`。
- **前置条件**
  - 案件未结案；勾选声明且说明不少于 6 字；
  - 非 `CONNECT_PLAN` 类实际回执的 `occurredAt` 不得晚于当前接收游标时间 `cursorTime()`；`CONNECT_PLAN` 必须携带有效带时区的 `dueAt` 且 `payload.actual = false`（只标记计划，不视为实际接驳）。
- **调用函数**
  - `src/app/controller.ts::submitFlow()` (`flowMode === 'evidence'`) -> `addSimulatedReceipt(kind, text, occurredAt)` -> `src/flow.ts::appendReceipt(flow, receipt)` -> `seek(index)`
- **状态变化**
  - 生成脱敏回执写入 `c.events`（按 `receivedAt` 排序）并调用 `appendReceipt` 写入不可变 `flow.receipts`，随后将游标移动至该新回执；
  - 若在 `04` 阶段补入 `LOADED` 实际装船回执，`projectFlow()` 推进至 `05`，且若与先前 `04` 人工签认冲突则自动触发 `manualStatus.reviewRequired = true`；
  - 若在 `05` 阶段补入 `CONNECT` / `ARRIVED` / `AVAILABLE` / `DELIVERED` / `SIGN`，对应里程碑或 `signEvidenceId` 实时更新；回拨游标至新回执之前，未来回执自动不可见。
- **成功可见结果**
  - 弹窗关闭；顶部 `#clock` 与「证据」页 `#count` / `#plot` 同步新增一条回执；
  - 处理页中央主时间线底部 `#miles`（「中转与目的港交付节点」）里程碑状态与「计划 / 实际」时间实时更新（如 `按时接驳`、`有凭证`）；「记录」页时间线与 `#rows` 明细表同步展示。
- **阻断可见结果**
  - 实际回执发生时间晚于当前游标时点：`#flowError` 提示 `业务发生时间不能晚于当前接收时点`，弹窗保持打开；
  - 若内核 `validateReceipt` 校验失败（如非法时区或跨案/跨箱）：抛 `BAD_INPUT` 并由 `#flowError` 展示。
- **对应测试**
  - 单元测试：`test/events.test.mjs`、`test/flow.test.mjs`（含 `CONNECT_PLAN requires explicit zoned dueAt`、`late-arriving on-time connection evidence`、`stage-changing evidence`）
  - 浏览器：`test/browser-flow.py`（`BK-2436` 补入 `LOADED` 进入 `05` 触发签认需重审及旧游标回放；`BK-2451` 补入迟到但按时的 `CONNECT`；`BK-2418` 补齐 6 条在途及签收凭证）

---

## 6. 暂停 / 恢复（`pauseFlow` / `resumeFlow`）

- **UI 入口**
  - **暂停**：`05` 未结案且未暂停时，位于 `#moreActions` 菜单中的 `#pauseBtn`（「暂停」）；
  - **恢复**：已暂停且未结案时，提升为「办理与跟踪」卡片唯一主按钮 `#resumeBtn`（「恢复」）；
  - 点击均打开 `#flowForm` 弹窗录入书面原因/恢复依据与核对声明。
- **前置条件**
  - 案件未结案；勾选声明且 `#flowNote` 不少于 6 字；内核要求非空 `reason` / `note`。
- **调用函数**
  - 暂停：`src/app/controller.ts::submitFlow()` (`flowMode === 'pause'`) -> `src/flow.ts::pauseFlow(flow, { id, at, actor, reason })`
  - 恢复：`src/app/controller.ts::submitFlow()` (`flowMode === 'resume'`) -> `src/flow.ts::resumeFlow(flow, { id, at, actor, note })`
- **状态变化**
  - 分别追加 `type: 'manual-control', action: 'pause' | 'resume'` 到 `flow.actions`，绝不删除或覆盖既有回执；
  - `projectFlow()` 以游标时点前最后一条 `pause`/`resume` 计算 `paused`、`nextOwner`（`暂停中 · 业务员`）与 `blockers`（`案件已暂停：...`）；回拨游标至暂停前则自动还原未暂停态。
- **成功可见结果**
  - 暂停后：`#headBadge` / `#flowState` 附加 `· 已暂停`（琥珀色），`#ownerText` 显示 `暂停中 · 业务员`，`#blockerBox` 列出暂停原因，主操作切换为 `#resumeBtn` 且 `#pauseBtn` 隐藏；
  - 恢复后：`· 已暂停` 消失，恢复原流程主操作；「记录」页时间线完整保留暂停与恢复双条留痕。
- **阻断可见结果**
  - 未勾选声明或原因不足 6 字：`#flowError` 阻断提示，弹窗保持打开。
- **对应测试**
  - 单元测试：`test/flow.test.mjs`（`pause and resume are timeline actions and replaying before them hides the pause`）
  - 浏览器：`test/browser-flow.py`（`BK-2451` 桌面暂停→恢复→旧游标隐藏验证，以及 390px 移动端通过 `#moreActions` 打开暂停弹窗无溢出验证）

---

## 7. 失约后重评（`reassessFlow`）

- **UI 入口**
  - 处理页「办理与跟踪」卡片：当 `p.tracking.reassessmentRequired === true`（存在确认失约 `MISSED` 且之后尚无 `reassess` 记录）且未暂停/未结案时，提升为深港蓝实底唯一主按钮 `#reassessBtn`（「失约后重评」），同时通过旁侧 `CHECK` 徽章与阻断条表达待重评语义；
  - 点击打开 `#flowForm` 弹窗录入重评结论与核对声明。
- **前置条件**
  - 存在已确认接驳失约（`tracking.exception != null`）且此后尚未完成重评；
  - 勾选声明且重评说明不少于 6 字；
  - 即使失约后又补入延迟接驳（`CONNECT`）或替代接驳计划（`CONNECT_PLAN`），内核仍保持 `reassessmentRequired === true`，不得绕过重评。
- **调用函数**
  - `src/app/controller.ts::submitFlow()` (`flowMode === 'reassess'`) -> `src/flow.ts::reassessFlow(flow, { id, at, actor, note })`
- **状态变化**
  - 向 `flow.actions` 追加 `type: 'manual-control', action: 'reassess'`；
  - `evaluateTracking()` 检测到晚于 `MISSED.receivedAt` 的 `reassess` 后将 `reassessmentRequired` 置为 `false`，清除「确认失约后需重评后续方案」阻断，但原始 `MISSED` 回执与失约记录仍保留在时间线中。
- **成功可见结果**
  - 弹窗关闭；`#blockerBox` 中「确认失约后需重评后续方案」阻断消失；`#reassessBtn` 隐藏；`#execDetails` 中 `H19–H20` 变为「确认失约已留档，重评已登记」；
  - 「记录」页时间线同时保留原 `接驳失约` 与 `人工处理`（重评）两条记录。
- **阻断可见结果**
  - 未完成重评前，`#blockerBox` 持续红框提示阻断，`#ownerText` 锁定为 `客服 · 重评后续方案`，且若尝试结案会被 `closeCase` 明确拒收。
- **对应测试**
  - 单元测试：`test/flow.test.mjs`（`confirmed missed connection appends one exception and requires re-evaluation`、`confirmed miss reassessment obligation survives later connection evidence and replacement plans`、`confirmed-miss reassessment is a closure precondition`）
  - 浏览器：`test/browser-flow.py`（`BK-2451` 确认失约 -> 补录延迟 `CONNECT` 与替代 `CONNECT_PLAN` 仍维持重评阻断 -> 完成重评解除阻断并保留双记录）

---

## 8. 签收结案（`closeCase`）

- **UI 入口**
  - 处理页「办理与跟踪」卡片：在 `05` 阶段且签收凭证、全票完整费用授权、签认有效、无未完成失约重评全部齐备时，提升为深港蓝实底唯一主按钮 `#closeBtn`（「签收结案核对」）；前提未齐时收纳在 `#moreActions` 中，仍允许触发以验证阻断明细；
  - 点击打开 `#flowForm` 弹窗，勾选签收与费用授权核对声明并填写结案说明后提交。
- **前置条件**
  - 内核 `closeCase()` 严格校验全部五项硬门槛：
    1. 存在对应实际签收凭证（`SIGN` 且 `payload.actual === true`）；
    2. 存在对应费用授权核对记录（`manual-authorization`）；
    3. `manualStatus.reviewRequired` 为 `false`（无待重审的失效人工签认）；
    4. `tracking.reassessmentRequired` 为 `false`（无未完成的确认失约重评）；
    5. 全部 `affected` 分提单均具备与当前 `proposal` 版本、金额、币种匹配的 `full` 授权（含 `schedule`/`cost`/`scope`）。
- **调用函数**
  - `src/app/controller.ts::submitFlow()` (`flowMode === 'close'`) -> `src/flow.ts::closeCase(flow, { id, at, actor, signEvidenceId, costAuthorizationId, note })`
- **状态变化**
  - 无论允许或拒绝，均向 `flow.actions` 追加 `type: 'manual-close'` 留痕记录（含 `allowed` 与 `reasons`）；
  - 仅当 `allowed === true` 时，`projectFlow()` 将 `stage` 转为 `'CLOSED'`、`closed: true`、`nextOwner: '已结案'`，所有业务操作按钮收起进入只读回放态；回拨游标至结案前时点则还原未结案状态。
- **成功可见结果**
  - 弹窗关闭；`#headBadge` 与 `#flowState` 变为绿色「已结案」，`#ownerText` 变为「已结案」，`#phaseLine`「结案」变为绿色「已结案」，所有写入按钮（含 `#closeBtn`）隐藏；
  - JSON 导出保持既有结构（`version: 'S01-R04'`、`flowVersion: 'T005-R01'`、`visit`、`observations`、`receipts`、`manual`、`flow`），其中 `flow.closed === true`、`flow.stage === 'CLOSED'`。
- **阻断可见结果**
  - 任一前置条件缺失时，弹窗保持打开，`#flowError` 展示 `结案阻断：...`（逐项列出缺失原因，如缺签收凭证、缺费用授权、签认需重审或失约未重评），案件保持未结案态并在时间线留痕。
- **对应测试**
  - 单元测试：`test/flow.test.mjs`（`closure refuses missing sign voucher or cost authorization`、`stale manual signoff blocks execution receipt and closure`、`confirmed-miss reassessment is a closure precondition`）
  - 浏览器：`test/browser-flow.py`（`BK-2436` 失效签认阻断结案 -> 显式重签后允许结案；`BK-2418` 缺前提阻断结案 -> 补齐授权与全链凭证后结案 -> 旧游标回放验证 -> JSON 导出一致性校验）

---

## 核对结论汇总

| 业务动作 | 内核函数 | UI 入口 ID | 阻断可否见 | 已通过自动化验证 |
|---|---|---|---|---|
| 1. 箱况确认/分流 | `reviewRoute` / `confirmRoute` | `#editRoute` / `#flowRouteBtn` -> `#routeForm` | 是（`#routeResult` + 禁用 `#submitRoute`） | `core.test`, `confirmation.test`, `flow.test`, `screen.mjs`, `view.py`, `policy.py`, `browser-flow.py` |
| 2. 客户授权 | `recordAuthorization` | `#authBtn` -> `#flowForm` | 是（`#flowError`） | `execution.test`, `flow.test`, `browser-flow.py` |
| 3. 办理条件复核 | `reviewExecutionForFlow` | `#executeBtn` -> `#flowForm` | 是（`#flowError` + `#blockerBox` + 时间线留痕） | `execution.test`, `flow.test`, `browser-flow.py` |
| 4. 实际办理回执 | `recordExecutionReceipt` | `#receiptBtn` -> `#flowForm` | 是（`#flowError`） | `execution.test`, `flow.test`, `browser-flow.py` |
| 5. 补证/业务回执 | `appendReceipt` | `#evidenceBtn` -> `#flowForm` | 是（`#flowError`） | `events.test`, `flow.test`, `browser-flow.py` |
| 6. 暂停/恢复 | `pauseFlow` / `resumeFlow` | `#pauseBtn` / `#resumeBtn` -> `#flowForm` | 是（`#flowError`） | `flow.test`, `browser-flow.py` |
| 7. 失约后重评 | `reassessFlow` | `#reassessBtn` -> `#flowForm` | 是（`#blockerBox` + 阻断结案） | `flow.test`, `browser-flow.py` |
| 8. 签收结案 | `closeCase` | `#closeBtn` -> `#flowForm` | 是（`#flowError` + 保持未结案 + 留痕） | `flow.test`, `browser-flow.py` |
