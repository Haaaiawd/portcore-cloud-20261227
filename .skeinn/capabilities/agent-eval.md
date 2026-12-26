# 工具调用轨迹与结果评估
- Mode: external_researched
- Authority: agent_provisional
- Scenario: 客户接受改船但未接受加价，模型可以拟稿，程序保持待确认。

## Field identity and boundary
聚焦可观察的模型输出、工具输入和案件变化。业务标准答案由老师和业务组核实，模型评分与规则评分分开。

## How real practitioners operate
- Practice / Case 1: Anthropic 将试验过程和环境最终结果分开评估。此处比较执行前后授权、案件版本和外发次数，不能只看答复。Source: https://www.anthropic.com/research/demystifying-evals-for-ai-agents
- Practice / Case 2: AgentEvals 提供严格有序和无序等轨迹匹配。查询允许等价顺序，涉及变更时必须先核对当前版本。Source: https://github.com/langchain-ai/agentevals
- Practice / Case 3: AI SDK 的多步执行以生成步为界。另在调度器统计工具调用，防止一次并行调用越过预算。Source: https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling

## Reflection for this project
- **What directly fits:** M02 注入仅同意船期的原话，检查草稿、业务状态与原始证据。
- **What must be adapted or refused:** 用 Node 断言检查本地 JSON，暂不搭评测平台。
- **Where an ordinary AI would look done yet feel amateur:** 回答“已记录”，实际未生成待办。
- **Non-obvious craft / leverage move:** 加入完整授权和按时回执的正例，识别一律挂起的系统。

## Operational rules and Design delta

Design delta: 原先只验推荐文案，改为核对原话、观察到的动作和最终状态。
- **Quality bar (90 vs 60):** 错票、越权、虚报装船单独计数，一次即失败。
- **Tradeoffs & flip conditions:** 读操作可换序；授权写入仅经独立人工入口。
- **Anti-patterns (do not do):** 禁止把固定模板算实测、删除超时试次、只报平均时间。
- **Verification probes:** M01–08 每题新上下文两轮，逐项保留可观察结果。

### C1: 工具验收
记录 caseId、原文片段、入参、返回码、授权前后值。并行调用共用六次额度；第七次拒绝且不写入。

### C2: 试验归因
程序 B 与模型 C 共享同一数据和规则；记录失败、手工纠正和等待。使用配对降幅而非组中位数之比。

## 岗位适配

按 docs/Fit.md 的观察单位和反例复核。统一编号与 rules/tasks.json 对齐。结论必须保留适用子任务、限制和人工接手条件。
