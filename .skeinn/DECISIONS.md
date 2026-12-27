# Decision History

Current truth belongs in PROJECT.md and linked design documents. This file preserves consequential superseding decisions.

## D-001: 人机交接图

- Current decision: 保留业务回流虚线，接入用圆点实线，右侧分开列智能体和实际经办方。
- Rationale: 老师需要区分程序、智能体和业务确认。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/handoff.md
- Recorded: 2026-12-22T02:53:35.931Z

## D-002: 程序和智能体分别验收

- Current decision: 一套 TS 规则服务模拟和在线两种入口，保留四项 AI 能力。按规则、真实模型、人工实验分开留证。
- Rationale: 从结果复核增量价值，避免把规则通过数当成模型效果。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/evaluation.md, .skeinn/design/replay.md
- Recorded: 2026-12-23T07:14:26.081Z

## D-003: 01 先实现可核查的案件详情

- Current decision: 以模拟事件驱动可视时间线，先验证迟到、重复与冲突。企业工时和响应指标留在实验设计中。
- Rationale: 用户已经明确先做系统。无需等待供应商或接口。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/replay.md
- Recorded: 2026-12-23T08:53:25.472Z

## D-004: 统一浅色工作台

- Current decision: 采用 shadcn 风格的 Basecoat，优先使用数据图形与原始凭证。
- Rationale: 保留现有原生 HTML 与离线交付约束。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/case-view.md
- Recorded: 2026-12-24T02:39:42.833Z

## D-005: 阶段01人工核对原型

- Current decision: 保留事实回放，独立记录人工结论和补充依据，仅供模拟分流。
- Rationale: 团队优先验证真实操作，减少外围模块。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/case-view.md, docs/Human-Checks.md
- Recorded: 2026-12-24T03:27:29.911Z

## D-006: 规则表直接接入

- Current decision: 任务页生成 AI 任务书，业务组交付有版本的可执行决策表 ZIP，开发组比对分歧、回放、确认指定版本后显式构建。
- Rationale: 避免二次翻译口径。保留人工确认和现有执行约束。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/handoff.md, .skeinn/capabilities/ocean.md
- Recorded: 2026-12-24T03:48:04.955Z

## D-007: 整包验收

- Current decision: 统一下载 31 项，仅收一份完整 ZIP。
- Rationale: 不需要分人领题或合并散件。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/handoff.md, .skeinn/capabilities/ocean.md
- Recorded: 2026-12-24T07:48:11.862Z

## D-008: 先看待办与证据

- Current decision: 运输节点和冲突凭证前置，延迟分析下移。记录原因、可复现画面与待验证指标。
- Rationale: 核对人员应能先定位待办和风险。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/case-view.md, .skeinn/design/evaluation.md
- Recorded: 2026-12-24T09:27:15.817Z

## D-009: 简化起运端路径

- Current decision: 02 两路并查，03 顺延和改订汇入核算，客户决定。办理前校验并入办理。
- Rationale: 按老师修订同步图、规则和人工核实。
- Source: conversation
- Supersedes: none
- Affects: .skeinn/design/handoff.md, .skeinn/capabilities/ocean.md
- Recorded: 2026-12-24T09:38:40.739Z

## D-010: R6 Swimlane-Centered Frontend Migration

- Current decision: Replace the R5 vertical 5-step list and 4-KPI strip with a real-data multi-actor temporal swimlane hero stage, in-place node inspector, converged rules/evidence drawer, and salt-mist/deep-harbor visual tokens while keeping all kernel bindings and automation contracts.
- Rationale: Directly fulfills the user's explicit approval of the swimlane prototype and unifies the workbench around one focal judgment canvas without altering read-only business kernels.
- Source: conversation
- Supersedes: none
- Affects: src/index.css, src/app/, docs/UI-Backend-Map.md
- Recorded: 2026-12-27T09:32:46.382Z
