# 港序 PortCore · 2026-12-22 初赛开发基线
## Intended result
客服用同一案件追踪多次异常，从一条通知查到受影响的票、可行方案、谁负责确认和下一跟进时间。老师五页图的 01 为入口及归档，02–05 根据客服逐项确认的结果分流，最新可信回执提供候选事实，可从任一状态开始。单场景和全程回放共用事件流。
## People and operating reality
客服核实、审发与登记，客户逐票同意，船公司、车队、场站、报关行提供业务回执。业务员自行线下协调，按需手填结果。未核实事实先补查，报价变动后重取授权。
## Boundaries and consequential assumptions
3–4 天，12 月 27 日提交。仅模拟数据和模拟办理。锁定 TypeScript、一个 Agent 四类能力、三个工具。先做 04 甩柜，再做 05 接驳，02/03 共用基础分流。不做真实发送、真实订舱、EDI、ERP、Rust 或重建前端。未确定模型凭据与比赛平台，失败降级为有标识的人工输入。
## Design document map
本轮范围以 Handoff-Plan.md、.skeinn/design/handoff.md、.skeinn/capabilities/ocean.md 和 .skeinn/tasks.json 为准。docs/PortCore-Flow.drawio 展示设计目标，不能当作实测结果。
## Completion and failure
现有 src/core.ts、src/case.html、test/core.test.mjs 为离线原型。已验证案件回放和 04 固定规则样例，尚无真实模型、四路联动或企业成效。每轮 npm test、npm run build，真实模型结果单列。阻塞时记录原因、责任人和下一动作，未验证任务保持开放。

## 01 案件详情
以 .skeinn/reviews.json 为进度依据。case-view.md 定义视觉和交互，replay.md 定义事件投影，model.md 仅定义未来工具接口。先观察业务员能否定位最近可信状态、待办与证据。实验优先考察每批正确处理所需人工工时、首份可发通知耗时和漏办票数，语义题用于排错。阈值待讨论。每次只推进已确认的一关。

## 人工确认优先级
交接以 docs/Human-Checks.md 为准。H01–H03 是明确要求，按路径逐项人工确认。程序、模型和回放不能代签。其余分工按原图整理，待业务复核。

## 当前评审
docs/Team.md 已收口 Q1–Q5。人工确认已接入案件详情，新增 src/confirmation.ts。S01-R05 为当前交接基线。阶段 01 待演示复核，后续开发仍需明确确认。

## 业务规则交接

统一任务见 rules/PortCore-Tasks.html。只收包含全部 31 项的一个 ZIP。按 rules/README.md 执行 receive.py，以 src/policy.ts 回放每项 READY、STOP、CHECK。对照来源和独立反例，记录人工决定，再以同一摘要发布。仅 A5 接入案件页，保留默认版本。执行 python test/policy.py，继续停在 01 复核。

R04 采用海运工作台命名，首屏默认冲突案。先验证发现与核对路径。通过后讨论 04 方案比较。

## 02、03 更新

按 docs/Flow-1224.md 和 docs/PortCore-Flow.drawio 复核。31 项统一交付，规则任务以 R05 为准。页面实验仍用 R04。阶段 01 待讨论。

R06 仅更新图例和分工表达。31 项规则继续使用 R05，案件页沿用 R04。阶段 01 待走查。
