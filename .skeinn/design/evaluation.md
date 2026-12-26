# 工具联调与可重复评估

- Kind: verification
- Status: ready

## Claims under test

分别验证规则能否正确拦截和放行、模型能否理解条件、增加模型后能否缩短处理时间。三项独立判定。门槛为讨论稿。

## Applied capabilities

agent-eval#C1 以业务状态和可观察工具轨迹核实，#C2 用同人配对控制个体熟练度。放弃仅比较人工与完整产品的方案，增加规则组隔离 AI 增量。

## Environments and fixtures

04 固定输入见 eval/gates.mjs。模型试题 M01–08 与计时试题 X/Y/Z 见 eval/Review.html，答案仅给评分者。锁定模型版本、提示词、运行批次及原始证据。开发人员不得把试题答案写入运行逻辑。

## Acceptance matrix

规则 0/9 误放且 3/3 正例通过。真实模型 16 次至少判对 15 次且重大错误 0。计时 6 人 18 次，C 相比 B 配对降幅中位数至少 20%，C 首答正确数至少等于 A、B 中较大值且 C 零误放。任何缺测单列。三项都过才称达到本轮综合目标。

## Commands and evidence

node --experimental-strip-types eval/gates.mjs 后 node eval/render.mjs。记录台导出 JSON。按 M01-1 等保存原文、工具轨迹、最终状态和评分理由。留存版本、参与者匿名号、顺序及秒表记录。正式对照开始前由团队冻结门槛。

## Negative and failure tests

离线降级、超时、重复请求、错误票号和旧授权都应保留。模型超时按错，计时超时或错办按 300 秒。计时含模型等待、改错，外部等待只用统一模拟回执。计时参与者从看到题面至正确提交方案、差价、状态及补问草稿。

## Known blind spots

小样本、同构题和固定回放只反映当前模拟范围。所有计时题都应补问，另看规则正例及模型完整同意题；不得推断全行业效率。正式部署前用未公开的新增输入独立复测。

## Related documents

eval/Review.html、START.md、eval/gates-result.json、.skeinn/capabilities/agent-eval.md。

三组使用相同的签认要求，保留核实及改错用时。没有人工确认就推进计为误放。另记实际参与工时与外部等待。

## 取证与样本
按 docs/Paper-Plan.md 保留匿名岗位、任务顺序、人工秒数、处理正误、系统与外部等待、证据引用以及反例。research/recorder.mjs 仅有独立测试，后续接入另验。先走查再计时。

## R04

按 docs/Fit.md 区分任务适配预判、产品走查、规则验证与模型增量。每轮留存原始依据、被否决的方案、版本前后画面与复测。使用 research/fit.csv。R04 等待走查，未测指标留空。
