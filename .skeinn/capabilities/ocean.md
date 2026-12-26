# 海运异常交接及授权
- Mode: codebase_grounded
- Authority: agent_provisional
- Scenario: BK-2418 进场甩柜后报价变化和后续接驳回执缺失。

## Field identity and boundary
NVO 客服负责收集证据、方案沟通、协调和归档。许可、报价和履约事实来自对应业务方。下述依据是老师的案例和本地原型，不是企业生产验证。
## How real practitioners operate
- Practice / Case 1: 先判断箱况，再区分申报、查验、放行、移箱许可。老师第 04 页 ops 明确要求向报关行与码头分别查证。当前 evaluate 只用 hold 这个简化标记，四个维度未实现。 — Source: docs/PortCore-Flow.drawio 第 04 页 ops，src/core.ts evaluate
- Practice / Case 2: 客户接受改船但没接受费用，须补问并保留原文。当前 canExecute 验证方案、版本和金额，缺逐票凭证校验。 — Source: test/core.test.mjs partial、stale、wrongPlan，老师第 02 页 auth
- Practice / Case 3: 承诺接驳时间到而无装船回执，先查证，确认失约才重评。 — Source: 老师第 05 页 late1、late2、offer，会议 00:00。
## Reflection for this project
- **What directly fits:** 将确认对象、费用、交期与来源按票存档。
- **What must be adapted or refused:** 只用模拟回执，操作员用演练按钮推进外部时间。
- **Where an ordinary AI would look done yet feel amateur:** 把等不到回执写成货物已误船。
- **Non-obvious craft / leverage move:** 业务发生时间与收到时间分开记，旧消息可补历史，不反推当前箱况。
## Operational rules and Design delta

Design delta · 单票统一授权 -> 按分提单、费用与操作范围逐项核对，见 Handoff-Plan.md 第 07 例。
- **Quality bar (90 vs 60):** 点开摘要可回到原话、方案版本和待确认项。
- **Tradeoffs & flip conditions:** 事实冲突时暂停受影响的操作，独立询价继续。新凭证核实后才重开。
- **Anti-patterns (do not do):** 不把空金额算零、不跨票授权、不用 ETA 代替送达日、不把进场当放行。
- **Verification probes:** 回放 V1 授权后涨价、同箱两票、乱序回执及失约更正，分别断言阻断与恢复。
- **Design delta (Before -> After):** 从一票一个布尔授权改为逐票版本和操作范围，从无回执自动异常改为先核查再重评。

### C1: 事件时序
先按接收时间切片，再按业务发生时间还原。实际事件与预计计划分开。晚到旧回执补入历史。来源同号异文进入核实，保留双方证据。对照 02、04、11、12。

### C2: 逐票授权
比对每张分提单的方案版本、费用、币种、承担方、范围与时限。部分同意只更新已同意字段。对照 05 至 09。

## 12 月 24 日人工分流修订
以 docs/Human-Checks.md 为准。replay.stage 和 route 只给出候选。客服从 H01 开始，确认是则进入对应页，确认否才继续下一判断。H03 否进 02。未决或新证据冲突先补查。签认需绑定当时的证据、箱票范围、操作人及时间，另存确认事件，模型工具禁止写入。查看历史不能形成确认。

## 业务规则交接

统一任务见 rules/PortCore-Tasks.html。只收包含全部 31 项的一个 ZIP。按 rules/README.md 执行 receive.py，以 src/policy.ts 回放每项 READY、STOP、CHECK。对照来源和独立反例，记录人工决定，再以同一摘要发布。仅 A5 接入案件页，保留默认版本。执行 python test/policy.py，继续停在 01 复核。

## 12 月 24 日修订 · 起运端

02 客户需求明确后，按客户意向查原船顺延、改订其他船公司或两者。03 顺延核实原箱和舱位后直接核算，改订另查空重箱。两页均列进场安排、截关变动、交付偏差、费用及承担方。超出交期或预算先说明差异，客户决定是否调整要求。不可满足的作业条件仍须补查或另找方案。

未回复催复，部分同意或拒绝后核实异议。找到新方案重问需求，没方案则暂停并协调。客户同意本版安排与费用后进入办理，在办理内部检查授权与资源。主管联系在线下，报价到期留作论文讨论。
